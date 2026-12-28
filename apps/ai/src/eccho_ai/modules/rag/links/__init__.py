"""Shared links read directly (Google Sheets, Docs, Slides), not scraped.

Each provider has one reader module with a `detect(url)` and a
`read(url, client=..., chunk_size=...)`. A link no reader knows returns None
and goes to the website scraper.
"""
from __future__ import annotations

import httpx

from eccho_ai.core.variables import AppVars
from eccho_ai.modules.rag.links import google
from eccho_ai.modules.rag.links.content import (
    LinkContent,
    LinkNotSharedError,
    LinkPart,
    LinkTooManyRowsError,
)

_READERS = (google,)
_TIMEOUT_SECONDS = 60
# The paste check stops reading at 25 s; the API waits up to 90 s, so a
# sleeping service still has time to wake up first.
CHECK_TIMEOUT_SECONDS = 25

__all__ = [
    "LinkContent",
    "LinkNotSharedError",
    "LinkPart",
    "LinkTooManyRowsError",
    "CHECK_TIMEOUT_SECONDS",
    "detect_link",
    "read_link",
]


def detect_link(url: str) -> tuple[str, str] | None:
    """(provider kind, file id) for a link a reader knows, else None."""
    for reader in _READERS:
        found = reader.detect(url)
        if found:
            return found
    return None


async def read_link(
    url: str,
    *,
    client: httpx.AsyncClient | None = None,
    chunk_size: int | None = None,
    timeout: float = _TIMEOUT_SECONDS,
) -> LinkContent | None:
    """The link's content, or None when no reader knows the link."""
    size = chunk_size or AppVars.RAG_CHUNK_SIZE
    if client is None:
        async with httpx.AsyncClient(timeout=timeout) as own:
            return await read_link(url, client=own, chunk_size=size)
    for reader in _READERS:
        content = await reader.read(url, client=client, chunk_size=size)
        if content is not None:
            return content
    return None
