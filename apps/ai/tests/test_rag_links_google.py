"""Google Sheets, Docs and Slides links read through Google's export links."""
from __future__ import annotations

import io
from datetime import datetime

import httpx
import pytest
from openpyxl import Workbook

from eccho_ai.modules.rag.constants import LINK_NOT_SHARED, LINK_TOO_MANY_ROWS
from eccho_ai.modules.rag.links import detect_link, read_link
from eccho_ai.modules.rag.links.google import rows_to_lines


SHEET_URL = "https://docs.google.com/spreadsheets/d/1Kq8vR2mXo7dLumi/edit#gid=0"
DOC_URL = "https://docs.google.com/document/d/1fT9cLumiDoc/edit?usp=sharing"
SLIDES_URL = "https://docs.google.com/presentation/d/1SlLumi/edit"


def _xlsx(sheets: dict[str, list[list]]) -> bytes:
    book = Workbook()
    book.remove(book.active)
    for name, rows in sheets.items():
        sheet = book.create_sheet(name)
        for row in rows:
            sheet.append(row)
    out = io.BytesIO()
    book.save(out)
    return out.getvalue()


def _client(handler) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.fixture(autouse=True)
def _public_dns(monkeypatch):
    # docs.google.com resolves to a public address; no real DNS in tests.
    async def allow(_host):
        return None

    monkeypatch.setattr("eccho_ai.llm.retrievers.safe_fetch._assert_host_allowed", allow)


def test_detect_link_names_the_google_kind_and_file():
    assert detect_link(SHEET_URL) == ("google_sheets", "1Kq8vR2mXo7dLumi")
    assert detect_link(DOC_URL) == ("google_docs", "1fT9cLumiDoc")
    assert detect_link(SLIDES_URL) == ("google_slides", "1SlLumi")
    assert detect_link("https://lumi.vn/menu") is None
    assert detect_link("https://docs.google.com/forms/d/abc/viewform") is None


def test_rows_become_labelled_lines_from_the_header():
    lines = rows_to_lines(
        [
            ["Tên", "Giá", "Tồn", None],
            ["Áo thun basic", 150000, 12, None],
            [None, None, None, None],
            ["Quần jean", 320000.5, None, "ghi chú"],
            ["Váy", 1.0, datetime(2027, 1, 4), None],
        ]
    )
    assert lines == [
        "Tên: Áo thun basic | Giá: 150000 | Tồn: 12",
        "Tên: Quần jean | Giá: 320000.5 | Cột 4: ghi chú",
        "Tên: Váy | Giá: 1 | Tồn: 04/01/2027",
    ]


def test_header_row_is_the_first_non_empty_row():
    assert rows_to_lines([[None, None], ["Tên", "Giá"], ["Bánh", 10]]) == ["Tên: Bánh | Giá: 10"]


async def test_reads_every_tab_of_a_public_sheet():
    body = _xlsx(
        {
            "Bánh kem": [["Tên", "Giá"], ["Bánh kem dâu", 320000], ["Mousse", 350000]],
            "Đồ uống": [["Tên", "Giá"], ["Trà đào", 45000]],
        }
    )

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.path == "/spreadsheets/d/1Kq8vR2mXo7dLumi/export"
        assert request.url.params["format"] == "xlsx"
        return httpx.Response(
            200,
            content=body,
            headers={"content-disposition": "attachment; filename*=UTF-8''B%E1%BA%A3ng%20gi%C3%A1.xlsx"},
        )

    async with _client(handler) as client:
        content = await read_link(SHEET_URL, client=client)

    assert content.provider == "google_sheets"
    assert content.title == "Bảng giá"
    assert [(p.name, p.rows) for p in content.parts] == [("Bánh kem", 2), ("Đồ uống", 1)]
    assert content.rows == 3
    # Each part leads with its tab name; a row is never split from its tab.
    assert content.documents[0].page_content.startswith("Trang tính: Bánh kem\n")
    assert "Tên: Trà đào | Giá: 45000" in content.documents[-1].page_content


async def test_packs_rows_into_documents_that_never_split_a_row():
    rows = [["Tên", "Mô tả"]] + [[f"Món {i}", "x" * 80] for i in range(40)]

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=_xlsx({"Menu": rows}))

    async with _client(handler) as client:
        content = await read_link(SHEET_URL, client=client, chunk_size=500)

    assert len(content.documents) > 1
    for document in content.documents:
        assert len(document.page_content) <= 500
        for line in document.page_content.splitlines()[1:]:
            assert line.startswith("Tên: Món ")


async def test_refuses_a_sheet_over_the_row_cap():
    rows = [["Tên"]] + [[f"Món {i}"] for i in range(5001)]

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=_xlsx({"Menu": rows}))

    async with _client(handler) as client:
        with pytest.raises(ValueError) as exc:
            await read_link(SHEET_URL, client=client)
    assert str(exc.value) == LINK_TOO_MANY_ROWS
    assert exc.value.rows == 5001


async def test_a_private_file_says_it_is_not_shared():
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "docs.google.com":
            return httpx.Response(302, headers={"location": "https://accounts.google.com/ServiceLogin?continue=x"})
        return httpx.Response(200, text="<html>sign in</html>")

    async with _client(handler) as client:
        with pytest.raises(ValueError) as exc:
            await read_link(DOC_URL, client=client)
    assert str(exc.value) == LINK_NOT_SHARED


async def test_reads_a_doc_and_slides_as_plain_text():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.params["format"] == "txt"
        if "/document/" in request.url.path:
            return httpx.Response(
                200,
                text="\ufeffChính sách đổi trả\n\nĐổi trong 7 ngày.",
                headers={"content-disposition": 'attachment; filename="Doi tra.txt"'},
            )
        return httpx.Response(200, text="Catalogue Tết\nBánh hộp 6 cái")

    async with _client(handler) as client:
        doc = await read_link(DOC_URL, client=client)
        slides = await read_link(SLIDES_URL, client=client)

    assert doc.provider == "google_docs"
    assert doc.title == "Doi tra"
    assert doc.text == "Chính sách đổi trả\n\nĐổi trong 7 ngày."
    assert doc.words == 8
    assert doc.rows == 0
    assert slides.provider == "google_slides"
    assert "Bánh hộp 6 cái" in slides.text


async def test_link_check_says_why_a_known_link_cannot_be_read(monkeypatch):
    from eccho_ai.modules.rag import routers
    from eccho_ai.modules.rag.links import LinkNotSharedError, LinkTooManyRowsError
    from eccho_ai.modules.rag.models import RAGLinkCheckRequest

    async def not_shared(_url, *, timeout):
        # Answers before the API's own 30 s limit on the paste check.
        assert timeout < 30
        raise LinkNotSharedError("x")

    async def too_big(_url, **_kwargs):
        raise LinkTooManyRowsError(7420)

    plain = await routers.check_link(RAGLinkCheckRequest(url="https://lumi.vn/menu"))
    assert plain.data is None

    monkeypatch.setattr(routers, "read_link", not_shared)
    res = await routers.check_link(RAGLinkCheckRequest(url=SHEET_URL))
    assert res.data == {"provider": "google_sheets", "error": "not_shared"}

    monkeypatch.setattr(routers, "read_link", too_big)
    res = await routers.check_link(RAGLinkCheckRequest(url=SHEET_URL))
    assert res.data == {"provider": "google_sheets", "error": "too_many_rows", "rows": 7420}


def test_stops_reading_rows_once_past_the_cap():
    read = 0

    def rows():
        nonlocal read
        yield ["Tên"]
        for i in range(100_000):
            read += 1
            yield [f"Món {i}"]

    lines = rows_to_lines(rows(), limit=10)

    assert len(lines) == 11
    assert read == 11
