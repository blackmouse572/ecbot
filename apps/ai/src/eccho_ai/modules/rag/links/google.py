"""Public Google Sheets, Docs and Slides, read through their export links.

A file shared as "anyone with the link can view" downloads without signing
in. A private one redirects to the Google sign-in page instead.
"""
from __future__ import annotations

import io
import re
from collections.abc import Iterable
from datetime import date, datetime, time
from email.message import Message

import httpx
from langchain_core.documents import Document

from eccho_ai.llm.retrievers.safe_fetch import safe_get
from eccho_ai.llm.retrievers.text_processing import normalize_text
from eccho_ai.modules.rag.constants import LINK_MAX_ROWS, LINK_NOT_SHARED
from eccho_ai.modules.rag.links.content import (
    LinkContent,
    LinkNotSharedError,
    LinkPart,
    LinkTooManyRowsError,
)

_LINK = re.compile(
    r"^https?://docs\.google\.com/(spreadsheets|document|presentation)/d/([A-Za-z0-9_-]{6,})"
)
_KINDS = {
    "spreadsheets": "google_sheets",
    "document": "google_docs",
    "presentation": "google_slides",
}
_EXPORT_FORMAT = {"google_sheets": "xlsx", "google_docs": "txt", "google_slides": "txt"}
_PATH = {"google_sheets": "spreadsheets", "google_docs": "document", "google_slides": "presentation"}


def detect(url: str) -> tuple[str, str] | None:
    """The kind of Google file a link points at and its id, or None."""
    match = _LINK.match(url.strip())
    if not match:
        return None
    return _KINDS[match.group(1)], match.group(2)


async def read(
    url: str, *, client: httpx.AsyncClient, chunk_size: int
) -> LinkContent | None:
    found = detect(url)
    if not found:
        return None
    kind, file_id = found
    export_url = (
        f"https://docs.google.com/{_PATH[kind]}/d/{file_id}/export?format={_EXPORT_FORMAT[kind]}"
    )
    response = await safe_get(client, export_url)
    # A private file sends the reader to sign in; a deleted one is a 404.
    if (
        response.request.url.host.endswith("accounts.google.com")
        or response.status_code in (401, 403, 404)
    ):
        raise LinkNotSharedError(LINK_NOT_SHARED)
    response.raise_for_status()

    title = _filename_title(response.headers.get("content-disposition"))
    source = {"source": url, "source_type": "url", "title": title}
    if kind == "google_sheets":
        return sheet_content(response.content, title=title, source=source, chunk_size=chunk_size)

    text = normalize_text(response.content.decode("utf-8-sig", errors="replace"))
    return LinkContent(
        provider=kind,
        title=title,
        text=text,
        documents=[Document(page_content=text, metadata={**source, "mime_type": "text/plain"})],
    )


def rows_to_lines(rows: Iterable[Iterable], *, limit: int | None = None) -> list[str]:
    """Each row as "Header: value | Header: value", from the first non-empty row's headers.

    Stops once it holds more than `limit` lines, so a sheet that will be
    refused is not read to its end.
    """
    header: list[str] | None = None
    lines: list[str] = []
    for row in rows:
        cells = [_cell(value) for value in row]
        if not any(cells):
            continue
        if header is None:
            header = cells
            continue
        pairs = [
            f"{header[i] if i < len(header) and header[i] else f'Cột {i + 1}'}: {value}"
            for i, value in enumerate(cells)
            if value
        ]
        lines.append(" | ".join(pairs))
        if limit is not None and len(lines) > limit:
            break
    return lines


def sheet_content(
    data: bytes,
    *,
    title: str | None,
    source: dict,
    chunk_size: int,
    provider: str = "google_sheets",
) -> LinkContent:
    """An XLSX workbook as one labelled line per row, tab by tab (Sheets, OneDrive Excel)."""
    from openpyxl import load_workbook

    book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    parts: list[LinkPart] = []
    documents: list[Document] = []
    texts: list[str] = []
    total = 0
    try:
        for sheet in book.worksheets:
            lines = rows_to_lines(sheet.iter_rows(values_only=True), limit=LINK_MAX_ROWS - total)
            if not lines:
                continue
            total += len(lines)
            if total > LINK_MAX_ROWS:
                # Refused before any text or page is built for it.
                raise LinkTooManyRowsError(total)
            parts.append(LinkPart(name=sheet.title, rows=len(lines)))
            heading = f"Trang tính: {sheet.title}"
            texts.append("\n".join([heading, *lines]))
            metadata = {**source, "mime_type": "text/plain", "sheet": sheet.title}
            documents.extend(
                Document(page_content=page, metadata=metadata)
                for page in pack_lines(heading, lines, chunk_size)
            )
    finally:
        book.close()
    return LinkContent(
        provider=provider,
        title=title,
        text="\n\n".join(texts),
        documents=documents,
        parts=parts,
    )


def pack_lines(heading: str, lines: list[str], limit: int) -> list[str]:
    """Rows packed into pages under the chunk size, each led by its tab name.

    A page under the limit is never split, so a row stays whole. A single row
    longer than the limit gets a page of its own and the splitter cuts it.
    """
    pages: list[str] = []
    page = heading
    for line in lines:
        if len(page) + 1 + len(line) > limit and page != heading:
            pages.append(page)
            page = heading
        page = f"{page}\n{line}"
    pages.append(page)
    return pages


def _cell(value) -> str:
    if value is None:
        return ""
    if isinstance(value, bool):
        return "Có" if value else "Không"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, datetime):
        if value.time() == time(0, 0):
            return value.strftime("%d/%m/%Y")
        return value.strftime("%d/%m/%Y %H:%M")
    if isinstance(value, date):
        return value.strftime("%d/%m/%Y")
    return " ".join(str(value).split())


def _filename_title(disposition: str | None) -> str | None:
    if not disposition:
        return None
    message = Message()
    message["content-disposition"] = disposition
    filename = message.get_filename()
    if not filename:
        return None
    return filename.rsplit(".", 1)[0] if "." in filename else filename
