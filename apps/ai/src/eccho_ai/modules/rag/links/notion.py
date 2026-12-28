"""Notion pages published to the web, read through Notion's own page API.

This is the endpoint notion.so loads public pages with; Notion does not
document it, so it can change without notice. A page that is not published
answers without its content (`role: none`) or with a 400.
"""
from __future__ import annotations

import asyncio
import re
import uuid
from urllib.parse import parse_qs, urlparse

import httpx
from langchain_core.documents import Document

from eccho_ai.llm.retrievers.text_processing import normalize_text
from eccho_ai.modules.rag.constants import LINK_MAX_ROWS, LINK_NOT_SHARED
from eccho_ai.modules.rag.links.content import (
    LinkContent,
    LinkNotSharedError,
    LinkPart,
    LinkTooManyRowsError,
)
from eccho_ai.modules.rag.links.google import pack_lines

PROVIDER = "notion"
_API = "https://www.notion.so/api/v3"
_HOST = re.compile(r"^(?:www\.)?notion\.so$|^[a-z0-9-]+\.notion\.site$")
_ID = re.compile(r"([0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})", re.IGNORECASE)
# Subpages read past the first, and requests sent at once.
_MAX_PAGES = 30
_PARALLEL = 4
# Chunks of 100 blocks one page may load.
_MAX_CHUNKS = 30

_PREFIX = {
    "header": "# ",
    "sub_header": "## ",
    "sub_sub_header": "### ",
    "bulleted_list": "- ",
    "numbered_list": "- ",
    "quote": "> ",
}
_TEXT_TYPES = {"text", "toggle", "callout", "code", "equation", *_PREFIX}
_WRAPPERS = {"column_list", "column", "transclusion_container"}
_DATABASES = {"collection_view", "collection_view_page"}


def detect(url: str) -> tuple[str, str] | None:
    """("notion", page id) for a notion.so or notion.site page link, or None."""
    try:
        parsed = urlparse(url.strip())
    except ValueError:
        return None
    if parsed.scheme not in ("http", "https") or not _HOST.match(parsed.hostname or ""):
        return None
    # ?p= is a page opened on top of another one.
    peek = parse_qs(parsed.query).get("p", [""])[0]
    found = _ID.findall(peek) or _ID.findall(parsed.path)
    if not found:
        return None
    return PROVIDER, str(uuid.UUID(found[-1]))


async def read(url: str, *, client: httpx.AsyncClient, chunk_size: int) -> LinkContent | None:
    found = detect(url)
    if not found:
        return None
    root_id = found[1]
    reader = _Reader(client)
    blocks = await reader.page(root_id, root=True)
    root = blocks.get(root_id)
    if not root or not root.get("type"):
        raise LinkNotSharedError(LINK_NOT_SHARED)

    title = _plain(root.get("properties", {}).get("title")) or None
    source = {"source": url, "source_type": "url", "title": title}
    sections: list[tuple[str, list[str]]] = []
    databases: list[tuple[str, list[str]]] = []
    queue = [(root_id, blocks)]
    seen = {root_id}
    while queue:
        page_id, page_blocks = queue.pop(0)
        walk = _Walk(page_blocks, page_id)
        walk.block(page_id, top=True)
        page_title = _plain(page_blocks[page_id].get("properties", {}).get("title"))
        if walk.lines:
            sections.append((page_title or (title or ""), walk.lines))
        for block_id, collection_id, view_id in walk.databases:
            name, rows = await reader.database(page_blocks[block_id], collection_id, view_id)
            if rows:
                databases.append((name, rows))
                if sum(len(lines) for _, lines in databases) > LINK_MAX_ROWS:
                    raise LinkTooManyRowsError(sum(len(lines) for _, lines in databases))
        children = [child for child in walk.subpages if child not in seen][
            : max(0, _MAX_PAGES - len(seen))
        ]
        seen.update(children)
        loaded = await asyncio.gather(*(reader.page(child) for child in children))
        queue.extend(
            (child, child_blocks)
            for child, child_blocks in zip(children, loaded)
            if child_blocks.get(child, {}).get("type")
        )

    documents: list[Document] = []
    texts: list[str] = []
    for name, lines in sections:
        text = normalize_text("\n".join([f"Trang: {name}", *lines]))
        texts.append(text)
        documents.append(
            Document(page_content=text, metadata={**source, "mime_type": "text/plain", "page": name})
        )
    for name, rows in databases:
        heading = f"Bảng: {name}"
        texts.append("\n".join([heading, *rows]))
        metadata = {**source, "mime_type": "text/plain", "sheet": name}
        documents.extend(
            Document(page_content=page, metadata=metadata)
            for page in pack_lines(heading, rows, chunk_size)
        )
    return LinkContent(
        provider=PROVIDER,
        title=title,
        text="\n\n".join(texts),
        documents=documents,
        parts=[LinkPart(name=name, rows=len(rows)) for name, rows in databases],
    )


class _Reader:
    def __init__(self, client: httpx.AsyncClient):
        self._client = client
        self._gate = asyncio.Semaphore(_PARALLEL)
        self.views: dict[str, dict] = {}

    async def _post(self, path: str, body: dict, *, root: bool = False) -> dict | None:
        """Notion's answer; None only when the linked page itself is not public.

        A refused subpage or database is an error, not an empty part, so an
        update fails and keeps the last good copy instead of dropping it.
        """
        async with self._gate:
            response = await self._client.post(f"{_API}/{path}", json=body)
        if root and response.status_code in (400, 401, 403, 404):
            return None
        response.raise_for_status()
        return response.json()

    async def page(self, page_id: str, *, root: bool = False) -> dict[str, dict]:
        """Every block of one page, keyed by id; blocks it can't see are left out.

        Database views on the page are kept too: queryCollection does not send them.
        """
        blocks: dict[str, dict] = {}
        cursor: dict = {"stack": []}
        for chunk in range(_MAX_CHUNKS):
            data = await self._post(
                "loadPageChunk",
                {
                    "pageId": page_id,
                    "limit": 100,
                    "cursor": cursor,
                    "chunkNumber": chunk,
                    "verticalColumns": False,
                },
                root=root,
            )
            if data is None:
                break
            record_map = data.get("recordMap", {})
            blocks.update(_records(record_map.get("block", {})))
            self.views.update(_records(record_map.get("collection_view", {})))
            cursor = data.get("cursor") or {"stack": []}
            if not cursor.get("stack"):
                break
        return blocks

    async def database(self, block: dict, collection_id: str, view_id: str) -> tuple[str, list[str]]:
        """A database's name and each row as "Field: value | Field: value"."""
        space = block.get("space_id") or block.get("spaceId") or ""
        data = await self._post(
            "queryCollection",
            {
                "collection": {"id": collection_id, "spaceId": space},
                "collectionView": {"id": view_id, "spaceId": space},
                "loader": {
                    "type": "reducer",
                    "reducers": {
                        "collection_group_results": {"type": "results", "limit": LINK_MAX_ROWS + 1}
                    },
                    "searchQuery": "",
                    "userTimeZone": "Asia/Ho_Chi_Minh",
                },
            },
        )
        if data is None:
            return "", []
        record_map = data.get("recordMap", {})
        collection = _records(record_map.get("collection", {})).get(collection_id, {})
        view = (
            _records(record_map.get("collection_view", {})).get(view_id) or self.views.get(view_id, {})
        )
        rows = _records(record_map.get("block", {}))
        result = (
            data.get("result", {}).get("reducerResults", {}).get("collection_group_results", {})
        )
        schema = collection.get("schema", {})
        order = [
            entry["property"]
            for entry in _view_properties(view)
            if entry.get("visible", True) and entry.get("property") in schema
        ] or list(schema)
        if "title" in order:
            order.remove("title")
        order.insert(0, "title")
        lines = []
        for row_id in result.get("blockIds", []):
            properties = rows.get(row_id, {}).get("properties", {})
            pairs = [
                f"{schema.get(key, {}).get('name') or 'Tên'}: {value}"
                for key in order
                if (value := _value(properties.get(key), schema.get(key, {}).get("type")))
            ]
            if pairs:
                lines.append(" | ".join(pairs))
        name = _plain(collection.get("name")) or _plain(block.get("properties", {}).get("title"))
        return name or "Bảng", lines


class _Walk:
    """One page's blocks turned into lines, noting its subpages and databases."""

    def __init__(self, blocks: dict[str, dict], page_id: str):
        self.blocks = blocks
        self.page_id = page_id
        self.lines: list[str] = []
        self.subpages: list[str] = []
        self.databases: list[tuple[str, str, str]] = []

    def block(self, block_id: str, *, top: bool = False, depth: int = 0) -> None:
        block = self.blocks.get(block_id)
        if not block or not block.get("alive", True):
            return
        kind = block.get("type")
        if kind in _DATABASES:
            collection = block.get("collection_id") or block.get("format", {}).get(
                "collection_pointer", {}
            ).get("id")
            views = block.get("view_ids") or []
            if collection and views:
                self.databases.append((block_id, collection, views[0]))
            if not top:
                return
        if kind == "page" and not top:
            self.subpages.append(block_id)
            return
        if kind == "transclusion_reference":
            pointer = block.get("format", {}).get("transclusion_reference_pointer", {})
            self.block(pointer.get("id", ""), depth=depth)
            return
        if kind == "table":
            self._table(block)
            return
        if kind in _TEXT_TYPES or kind == "to_do":
            text = _plain(block.get("properties", {}).get("title"))
            if text:
                prefix = _PREFIX.get(kind, "")
                if kind == "to_do":
                    checked = _plain(block.get("properties", {}).get("checked")) == "Yes"
                    prefix = "[x] " if checked else "[ ] "
                self.lines.append("  " * depth + prefix + text)
        elif kind == "bookmark":
            link = _plain(block.get("properties", {}).get("link"))
            label = _plain(block.get("properties", {}).get("title")) or link
            if link:
                self.lines.append("  " * depth + f"{label}: {link}")
        nested = depth if top or kind in _WRAPPERS else depth + 1
        for child in block.get("content", []) if kind not in _DATABASES else []:
            self.block(child, depth=nested)

    def _table(self, block: dict) -> None:
        from eccho_ai.modules.rag.links.google import rows_to_lines

        columns = block.get("format", {}).get("table_block_column_order", [])
        rows = [
            [_plain(self.blocks.get(row, {}).get("properties", {}).get(column)) for column in columns]
            for row in block.get("content", [])
        ]
        if not block.get("format", {}).get("table_block_column_header"):
            rows.insert(0, [f"Cột {i + 1}" for i in range(len(columns))])
        self.lines.extend(rows_to_lines(rows))


def _view_properties(view: dict) -> list[dict]:
    """The view's own field list (order and hidden fields), whatever its layout."""
    view_format = view.get("format", {})
    return view_format.get(f"{view.get('type')}_properties") or view_format.get(
        "table_properties", []
    )


def _records(table: dict) -> dict[str, dict]:
    """Notion wraps each record as {"value": {...}} or {"value": {"value": {...}}}."""
    out = {}
    for record_id, record in table.items():
        value = record.get("value", {}) if isinstance(record, dict) else {}
        if isinstance(value, dict) and isinstance(value.get("value"), dict):
            value = value["value"]
        if isinstance(value, dict) and value.get("role") != "none":
            out[record_id] = value
    return out


def _plain(rich) -> str:
    """Rich text as plain text: mentions of other pages and people are dropped, dates kept."""
    if not isinstance(rich, list):
        return ""
    parts = []
    for segment in rich:
        if not segment:
            continue
        text = segment[0] if isinstance(segment[0], str) else ""
        if text == "‣":
            text = ""
            for decoration in segment[1] if len(segment) > 1 else []:
                if decoration and decoration[0] == "d" and isinstance(decoration[1], dict):
                    text = _date(decoration[1])
        parts.append(text)
    return " ".join("".join(parts).split())


def _date(value: dict) -> str:
    start = _vn_date(value.get("start_date"))
    end = _vn_date(value.get("end_date"))
    if value.get("start_time"):
        start = f"{start} {value['start_time']}"
    return f"{start} - {end}" if end else start


def _vn_date(iso: str | None) -> str:
    if not iso:
        return ""
    year, _, rest = iso.partition("-")
    month, _, day = rest.partition("-")
    return f"{day}/{month}/{year}" if day else iso


def _value(rich, kind: str | None) -> str:
    if kind == "checkbox":
        return "Có" if _plain(rich) == "Yes" else ""
    if kind in ("person", "relation", "file"):
        return ""
    return _plain(rich)
