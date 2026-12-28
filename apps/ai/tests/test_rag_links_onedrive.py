"""OneDrive Word and Excel links, read with a guest token like OneDrive's viewer."""

from __future__ import annotations

import io
import os

import httpx
import pytest
from docx import Document as DocxDocument
from openpyxl import Workbook

from eccho_ai.modules.rag.constants import LINK_NOT_SHARED, LINK_TOO_MANY_ROWS
from eccho_ai.modules.rag.links import detect_link, google, onedrive, read_link

WORD = "https://1drv.ms/w/c/a1b2c3d4e5f60718/IQBMenuLumiShop000000000001?e=abc123"
EXCEL = "https://1drv.ms/x/c/a1b2c3d4e5f60718/IQBPriceLumiShop00000000001?e=def456"
DOWNLOAD = "https://my.microsoftpersonalcontent.com/download/file1"


def _docx() -> bytes:
    document = DocxDocument()
    document.add_paragraph("Lumi Shop mở cửa 8:00 đến 21:00.")
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).text, table.cell(0, 1).text = "Món", "Giá"
    table.cell(1, 0).text, table.cell(1, 1).text = "Trà đào", "35.000đ"
    out = io.BytesIO()
    document.save(out)
    return out.getvalue()


def _xlsx(rows: int = 2) -> bytes:
    book = Workbook()
    sheet = book.active
    sheet.title = "Bảng giá"
    sheet.append(["Tên", "Giá"])
    for i in range(rows):
        sheet.append([f"Áo {i}", 150000])
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def _client(name: str, body: bytes, item_status: int = 200, seen: list | None = None):
    def handler(request: httpx.Request) -> httpx.Response:
        if seen is not None:
            seen.append(request)
        if request.url.host == "api-badgerp.svc.ms":
            return httpx.Response(200, json={"authScheme": "badger", "token": "guest"})
        if request.url.path.endswith("/driveitem"):
            if item_status != 200:
                return httpx.Response(
                    item_status, json={"error": {"code": "accessDenied"}}
                )
            return httpx.Response(
                200, json={"name": name, "@content.downloadUrl": DOWNLOAD}
            )
        if str(request.url) == DOWNLOAD:
            return httpx.Response(200, content=body)
        return httpx.Response(404)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def test_detect_link_knows_word_and_excel_by_the_link():
    assert detect_link(WORD) == ("onedrive_word", WORD)
    assert detect_link(EXCEL) == ("onedrive_excel", EXCEL)
    assert detect_link("https://onedrive.live.com/:x:/g/personal/A1B2/IQBP?e=1")[0] == (
        "onedrive_excel"
    )
    # PowerPoint, folders and look-alike hosts are not read.
    assert detect_link("https://1drv.ms/p/c/a1b2/IQBSlides") is None
    assert detect_link("https://1drv.ms/f/c/a1b2/IgBFolder") is None
    assert detect_link("https://1drv.ms.evil.com/w/c/a1b2/IQB") is None


async def test_reads_a_word_file_with_a_guest_token():
    seen: list = []
    async with _client("Giờ mở cửa.docx", _docx(), seen=seen) as client:
        content = await read_link(WORD, client=client, chunk_size=2000)

    assert content.provider == "onedrive_word"
    assert content.title == "Giờ mở cửa"
    assert content.text.splitlines() == [
        "Lumi Shop mở cửa 8:00 đến 21:00.",
        "Món | Giá",
        "Trà đào | 35.000đ",
    ]
    item = next(r for r in seen if r.url.path.endswith("/driveitem"))
    assert item.headers["authorization"] == "Badger guest"
    assert item.headers["prefer"] == "autoredeem"
    # The shares API id is "u!" + the link in unpadded base64url.
    assert item.url.path.split("/")[-2] == onedrive._share_id(WORD)
    assert "=" not in onedrive._share_id(WORD)


async def test_reads_an_excel_file_as_labelled_rows():
    async with _client("Bảng giá.xlsx", _xlsx()) as client:
        content = await read_link(EXCEL, client=client, chunk_size=2000)

    assert content.provider == "onedrive_excel"
    assert [(p.name, p.rows) for p in content.parts] == [("Bảng giá", 2)]
    assert content.text.splitlines()[1] == "Tên: Áo 0 | Giá: 150000"


@pytest.mark.parametrize("status", [401, 403, 404])
async def test_a_link_that_is_not_shared_says_so(status):
    async with _client("x.docx", b"", item_status=status) as client:
        with pytest.raises(ValueError, match=LINK_NOT_SHARED):
            await read_link(WORD, client=client)


async def test_an_excel_file_over_the_row_cap_is_refused(monkeypatch):
    monkeypatch.setattr(google, "LINK_MAX_ROWS", 1)
    async with _client("Bảng giá.xlsx", _xlsx(rows=2)) as client:
        with pytest.raises(ValueError, match=LINK_TOO_MANY_ROWS):
            await read_link(EXCEL, client=client)


async def test_an_old_word_file_is_unreadable_not_misread():
    async with _client("Cũ.doc", b"\xd0\xcf\x11\xe0") as client:
        with pytest.raises(ValueError, match=r"not \.docx"):
            await read_link(WORD, client=client)


@pytest.mark.skipif(
    not os.getenv("LIVE_ONEDRIVE_URL"),
    reason="calls Microsoft; set LIVE_ONEDRIVE_URL to a public OneDrive Word or Excel link",
)
async def test_live_public_onedrive_file():
    content = await read_link(os.environ["LIVE_ONEDRIVE_URL"])
    assert content.provider.startswith("onedrive_")
    assert content.text
