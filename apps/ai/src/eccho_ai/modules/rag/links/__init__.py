"""Shared links read directly (Google Sheets, Docs, Slides, Notion, Airtable, OneDrive), not scraped.

Each provider has one reader module with a `detect(url)` and a
`read(url, client=..., chunk_size=...)`. A link no reader knows returns None
and goes to the website scraper.
"""
from __future__ import annotations

import asyncio
from datetime import UTC, date, datetime

import httpx
import sentry_sdk

from eccho_ai.core.variables import AppVars
from eccho_ai.modules.rag.links import airtable, google, notion, onedrive
from eccho_ai.modules.rag.links.content import (
    LinkContent,
    LinkNotSharedError,
    LinkPart,
    LinkTooManyRowsError,
)

_READERS = (google, notion, airtable, onedrive)
_TIMEOUT_SECONDS = 60
# The paste check stops reading at 25 s; the API waits up to 90 s, so a
# sleeping service still has time to wake up first.
CHECK_TIMEOUT_SECONDS = 25

__all__ = [
    "CHECK_TIMEOUT_SECONDS",
    "LinkContent",
    "LinkNotSharedError",
    "LinkPart",
    "LinkTooManyRowsError",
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
            return await read_link(url, client=own, chunk_size=size, timeout=timeout)
    for reader in _READERS:
        try:
            # One deadline for the whole read: a reader can make many requests.
            async with asyncio.timeout(timeout):
                content = await reader.read(url, client=client, chunk_size=size)
        except (LinkNotSharedError, LinkTooManyRowsError):
            raise
        except Exception as exc:
            _report_once(reader.__name__.rsplit(".", 1)[-1], exc)
            raise
        if content is not None:
            return content
    return None


# Readers that already sent a Sentry event today, so a broken one is one alert a day.
_REPORTED: dict[str, date] = {}


def _report_once(reader: str, exc: Exception) -> None:
    today = datetime.now(UTC).date()
    if _REPORTED.get(reader) == today:
        return
    _REPORTED[reader] = today
    with sentry_sdk.new_scope() as scope:
        scope.set_tag("link_reader", reader)
        sentry_sdk.capture_exception(exc)
