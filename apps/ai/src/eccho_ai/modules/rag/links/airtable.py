"""Airtable views shared by link, read the way the shared-view page loads them.

The share page carries a signed data URL for its view; this reader fetches
that page, then the data URL. Airtable does not document either, so they can
change without notice. A link whose share was turned off answers 404.
"""
from __future__ import annotations

import json
import re
from datetime import datetime
from zoneinfo import ZoneInfo

import httpx
from langchain_core.documents import Document

from eccho_ai.modules.rag.constants import LINK_MAX_ROWS, LINK_NOT_SHARED
from eccho_ai.modules.rag.links.content import (
    LinkContent,
    LinkNotSharedError,
    LinkPart,
    LinkTooManyRowsError,
)
from eccho_ai.modules.rag.links.google import pack_lines

PROVIDER = "airtable"
_ORIGIN = "https://airtable.com"
_LINK = re.compile(
    r"^https?://(?:www\.)?airtable\.com/(?:embed/)?(?:(app[A-Za-z0-9]{14})/)?(shr[A-Za-z0-9]{14})(?:[/?#]|$)"
)
_DATA_URL = re.compile(r'var urlWithParams = "([^"]+)"')
_APP_ID = re.compile(r"/(app[A-Za-z0-9]{14})/")
_ISO = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$")
_ZONE = ZoneInfo("Asia/Ho_Chi_Minh")
# The share page only carries its data URL for a browser it knows.
_BROWSER = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
_SKIPPED = {"multipleAttachment", "collaborator", "multipleCollaborators", "button"}


def detect(url: str) -> tuple[str, str] | None:
    """("airtable", share id) for an airtable.com shared view link, or None."""
    match = _LINK.match(url.strip())
    return (PROVIDER, match.group(2)) if match else None


async def read(url: str, *, client: httpx.AsyncClient, chunk_size: int) -> LinkContent | None:
    found = detect(url)
    if not found:
        return None
    page = await client.get(
        f"{_ORIGIN}/{found[1]}", headers={"user-agent": _BROWSER}, follow_redirects=True
    )
    if page.status_code in (401, 403, 404) or page.url.host != "airtable.com":
        raise LinkNotSharedError(LINK_NOT_SHARED)
    page.raise_for_status()
    data_url = _DATA_URL.search(page.text)
    app_id = _APP_ID.search(page.url.path + "/")
    if not data_url or not app_id:
        # A share page without its view: a form, an interface, or a changed page.
        raise ValueError("Airtable share page has no view data")
    path = json.loads(f'"{data_url.group(1)}"').replace(
        "%22allowMsgpackOfResult%22%3Atrue", "%22allowMsgpackOfResult%22%3Afalse"
    )
    response = await client.get(
        f"{_ORIGIN}{path}",
        headers={
            "user-agent": _BROWSER,
            "x-airtable-application-id": app_id.group(1),
            "x-requested-with": "XMLHttpRequest",
            "x-time-zone": "Asia/Ho_Chi_Minh",
            "x-user-locale": "vi",
        },
    )
    response.raise_for_status()
    table = response.json()["data"]["table"]
    title, lines = table_lines(table, view_id=path.split("/")[3])
    source = {"source": url, "source_type": "url", "title": title}
    heading = f"Bảng: {title}"
    metadata = {**source, "mime_type": "text/plain", "sheet": title}
    return LinkContent(
        provider=PROVIDER,
        title=title,
        text="\n".join([heading, *lines]),
        documents=[
            Document(page_content=page_text, metadata=metadata)
            for page_text in pack_lines(heading, lines, chunk_size)
        ],
        parts=[LinkPart(name=title, rows=len(lines))],
    )


def table_lines(table: dict, *, view_id: str) -> tuple[str, list[str]]:
    """The view's name and its rows as "Field: value | Field: value", as the view shows them."""
    columns = {column["id"]: column for column in table.get("columns", [])}
    view = next((v for v in table.get("views", []) if v.get("id") == view_id), {})
    order = [
        entry["columnId"]
        for entry in view.get("columnOrder") or table.get("meaningfulColumnOrder", [])
        if entry.get("visibility", True) and entry.get("columnId") in columns
    ]
    rows = {row["id"]: row for row in table.get("rows", [])}
    # The view's own rows, even when its filter leaves none; every row only
    # when Airtable sends no order for the view at all.
    row_ids = (
        [entry["rowId"] for entry in view["rowOrder"] if entry.get("visibility", True)]
        if isinstance(view.get("rowOrder"), list)
        else list(rows)
    )
    if len(row_ids) > LINK_MAX_ROWS:
        raise LinkTooManyRowsError(len(row_ids))
    lines = []
    for row_id in row_ids:
        cells = rows.get(row_id, {}).get("cellValuesByColumnId", {})
        pairs = [
            f"{columns[column_id]['name']}: {value}"
            for column_id in order
            if (value := _value(cells.get(column_id), columns[column_id]))
        ]
        if pairs:
            lines.append(" | ".join(pairs))
    name = table.get("name") or "Bảng"
    if view.get("name") and view["name"] != name:
        name = f"{name} ({view['name']})"
    return name, lines


def _value(value, column: dict) -> str:
    kind = column.get("type")
    options = column.get("typeOptions") or {}
    if value is None or kind in _SKIPPED:
        return ""
    if kind == "checkbox":
        return "Có" if value else ""
    if kind in ("select", "multiSelect"):
        choices = options.get("choices", {})
        ids = value if isinstance(value, list) else [value]
        return ", ".join(choices.get(i, {}).get("name", "") for i in ids if i in choices)
    if kind == "foreignKey":
        return ", ".join(
            str(link.get("foreignRowDisplayName") or "") for link in value if isinstance(link, dict)
        ).strip(", ")
    if kind == "date" and isinstance(value, str):
        return _date(value, with_time=bool(options.get("isDateTime")))
    if isinstance(value, dict) and "valuesByForeignRowId" in value:
        return ", ".join(
            _scalar(item)
            for row in value.get("foreignRowIdOrder", [])
            for item in value["valuesByForeignRowId"].get(row, [])
            if _scalar(item)
        )
    if isinstance(value, dict) and "documentValue" in value:
        return " ".join(
            "".join(part.get("insert", "") for part in value["documentValue"]).split()
        )
    if isinstance(value, list):
        return ", ".join(text for item in value if (text := _scalar(item)))
    return _scalar(value)


def _scalar(value) -> str:
    if isinstance(value, bool):
        return "Có" if value else "Không"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, str):
        if _ISO.match(value):
            return _date(value, with_time=value[11:19] != "00:00:00")
        return " ".join(value.split())
    return ""


def _date(value: str, *, with_time: bool) -> str:
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        return value
    if not with_time:
        return moment.strftime("%d/%m/%Y")
    return moment.astimezone(_ZONE).strftime("%d/%m/%Y %H:%M")
