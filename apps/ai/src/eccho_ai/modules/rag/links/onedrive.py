"""OneDrive Word and Excel files shared by link, read the way OneDrive's own viewer does.

A visitor without a Microsoft account gets a guest ("Badger") token, then asks
the shares API for the file behind the link. Microsoft does not document this
for other apps, so it can change without notice. A link that was never shared,
or whose share was removed, is refused with 401, 403 or 404.
"""

from __future__ import annotations

import base64
import re

import httpx
from langchain_core.documents import Document

from eccho_ai.llm.retrievers.text_processing import docx_text, normalize_text
from eccho_ai.modules.rag.constants import LINK_NOT_SHARED
from eccho_ai.modules.rag.links.content import LinkContent, LinkNotSharedError
from eccho_ai.modules.rag.links.google import sheet_content

# The app id OneDrive's web viewer asks guest tokens for.
_GUEST_APP_ID = "5cbed6ac-a083-4e14-b191-b4ba07653de2"
_TOKEN_URL = "https://api-badgerp.svc.ms/v1.0/token"
_SHARES_URL = "https://my.microsoftpersonalcontent.com/_api/v2.0/shares"
# The letter in the link says what opens it: x Excel, w Word.
_LINK = re.compile(
    r"^https?://(?:1drv\.ms/([xw])/|onedrive\.live\.com/:([xw]):/)[^\s?#]+"
)
_KINDS = {"x": "onedrive_excel", "w": "onedrive_word"}
_EXTENSIONS = {"onedrive_excel": ".xlsx", "onedrive_word": ".docx"}


def detect(url: str) -> tuple[str, str] | None:
    """(provider kind, share link) for a OneDrive Word or Excel link, or None."""
    link = url.strip()
    match = _LINK.match(link)
    if not match:
        return None
    return _KINDS[match.group(1) or match.group(2)], link


async def read(
    url: str, *, client: httpx.AsyncClient, chunk_size: int
) -> LinkContent | None:
    found = detect(url)
    if not found:
        return None
    kind, link = found
    token = await client.post(_TOKEN_URL, json={"appId": _GUEST_APP_ID})
    token.raise_for_status()
    item = await client.get(
        f"{_SHARES_URL}/{_share_id(link)}/driveitem",
        headers={
            "authorization": f"Badger {token.json()['token']}",
            # Opens the share for this guest, as following the link would.
            "prefer": "autoredeem",
        },
    )
    if item.status_code in (401, 403, 404):
        raise LinkNotSharedError(LINK_NOT_SHARED)
    item.raise_for_status()
    meta = item.json()
    name: str = meta.get("name") or ""
    if not name.lower().endswith(_EXTENSIONS[kind]):
        # An old .doc/.xls, or a link whose letter doesn't match the file.
        raise ValueError(f"OneDrive file is not {_EXTENSIONS[kind]}")
    file = await client.get(meta["@content.downloadUrl"])
    file.raise_for_status()

    title = name.rsplit(".", 1)[0] or None
    source = {"source": url, "source_type": "url", "title": title}
    if kind == "onedrive_excel":
        return sheet_content(
            file.content,
            title=title,
            source=source,
            chunk_size=chunk_size,
            provider=kind,
        )
    text = normalize_text(docx_text(file.content))
    return LinkContent(
        provider=kind,
        title=title,
        text=text,
        documents=[
            Document(page_content=text, metadata={**source, "mime_type": "text/plain"})
        ],
    )


def _share_id(link: str) -> str:
    """The shares API's id for a sharing link: "u!" + unpadded base64url."""
    encoded = base64.urlsafe_b64encode(link.encode()).decode().rstrip("=")
    return f"u!{encoded}"
