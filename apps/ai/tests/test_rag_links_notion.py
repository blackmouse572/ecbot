"""Notion pages published to the web, read through Notion's page API."""
from __future__ import annotations

import json
import os

import httpx
import pytest

from eccho_ai.modules.rag.constants import LINK_NOT_SHARED, LINK_TOO_MANY_ROWS
from eccho_ai.modules.rag.links import detect_link, notion, read_link

ROOT = "11111111-1111-4111-8111-111111111111"
SUB = "22222222-2222-4222-8222-222222222222"
DB = "33333333-3333-4333-8333-333333333333"
URL = "https://lumi.notion.site/Menu-Lumi-11111111111141118111111111111111"


def _block(block_id: str, kind: str, title: str | None = None, **extra) -> dict:
    value = {"id": block_id, "type": kind, "alive": True, **extra}
    if title is not None:
        value["properties"] = {**value.get("properties", {}), "title": [[title]]}
    # Notion now nests each record one level deeper; both shapes are read.
    return {"value": {"value": value, "role": "reader"}}


PAGES = {
    ROOT: {
        ROOT: _block(ROOT, "page", "Menu Lumi", content=["a", "b", "c", SUB, DB, "t", "dead"]),
        "a": _block("a", "header", "Đồ uống"),
        "b": _block("b", "bulleted_list", "Trà đào: 45.000đ", content=["b1"]),
        "b1": _block("b1", "text", "Ít ngọt được"),
        "c": {
            "value": {
                "id": "c",
                "type": "text",
                "alive": True,
                "properties": {
                    "title": [
                        ["Mở cửa từ "],
                        ["‣", [["d", {"type": "date", "start_date": "2027-01-04"}]]],
                        [" tại "],
                        ["‣", [["p", "some-page-id"]]],
                        ["quận 1"],
                    ]
                },
            }
        },
        SUB: _block(SUB, "page", "Chính sách đổi trả"),
        DB: _block(
            DB, "collection_view", collection_id="col-1", view_ids=["view-1"], space_id="sp"
        ),
        "t": _block(
            "t",
            "table",
            content=["r1", "r2"],
            format={"table_block_column_order": ["x", "y"], "table_block_column_header": True},
        ),
        "r1": {"value": {"id": "r1", "type": "table_row", "properties": {"x": [["Size"]], "y": [["Giá"]]}}},
        "r2": {"value": {"id": "r2", "type": "table_row", "properties": {"x": [["M"]], "y": [["150.000đ"]]}}},
        "dead": _block("dead", "text", "Đã xóa", alive=False),
    },
    SUB: {
        SUB: _block(SUB, "page", "Chính sách đổi trả", content=["s1"]),
        "s1": _block("s1", "text", "Đổi trong 7 ngày."),
    },
}


# Sent with the page by loadPageChunk; queryCollection does not send views.
VIEWS = {
    "view-1": {
        "value": {
            "type": "table",
            "format": {
                "table_properties": [
                    {"property": "price", "visible": True},
                    {"property": "secret", "visible": False},
                    {"property": "stock", "visible": True},
                    {"property": "who", "visible": True},
                    {"property": "title", "visible": True},
                ]
            },
        }
    }
}


def _rows(count: int) -> dict:
    blocks = {
        f"row-{i}": {
            "value": {
                "id": f"row-{i}",
                "properties": {
                    "title": [[f"Áo {i}"]],
                    "price": [["150000"]],
                    "stock": [["Yes"]],
                    "who": [["‣", [["u", "user-id"]]]],
                    "secret": [["90000"]],
                },
            }
        }
        for i in range(count)
    }
    return {
        "result": {
            "reducerResults": {
                "collection_group_results": {"blockIds": list(blocks), "hasMore": False}
            }
        },
        "recordMap": {
            "block": blocks,
            "collection": {
                "col-1": {
                    "value": {
                        "name": [["Sản phẩm"]],
                        "schema": {
                            "title": {"name": "Tên", "type": "title"},
                            "price": {"name": "Giá", "type": "number"},
                            "stock": {"name": "Còn hàng", "type": "checkbox"},
                            "who": {"name": "Người tạo", "type": "person"},
                            "secret": {"name": "Giá vốn", "type": "number"},
                        },
                    }
                }
            },
        },
    }


def _client(
    pages=PAGES, rows: int = 2, calls: list | None = None, refused: set | None = None
) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.host == "www.notion.so"
        body = json.loads(request.content)
        if calls is not None:
            calls.append((request.url.path, body))
        if request.url.path.endswith("/loadPageChunk"):
            blocks = pages.get(body["pageId"])
            if blocks is None or body["pageId"] in (refused or set()):
                return httpx.Response(400, json={"isNotionError": True})
            record_map = {"block": blocks, "collection_view": VIEWS if body["pageId"] == ROOT else {}}
            return httpx.Response(200, json={"cursor": {"stack": []}, "recordMap": record_map})
        if request.url.path.endswith("/queryCollection"):
            if "queryCollection" in (refused or set()):
                return httpx.Response(403)
            return httpx.Response(200, json=_rows(rows))
        return httpx.Response(404)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def test_detect_link_finds_the_page_id_on_notion_links():
    page = ("notion", ROOT)
    assert detect_link(URL) == page
    assert detect_link("https://www.notion.so/lumi/11111111111141118111111111111111?v=abc") == page
    assert detect_link(f"https://notion.so/{ROOT}") == page
    assert (
        detect_link("https://www.notion.so/lumi/Home-aaaaaaaaaaaa4aaa8aaaaaaaaaaaaaaa?p=11111111111141118111111111111111")
        == page
    )
    assert detect_link("https://notion.site.evil.com/11111111111141118111111111111111") is None
    assert detect_link("https://www.notion.so/lumi") is None


async def test_reads_the_page_its_subpages_and_databases():
    async with _client() as client:
        content = await read_link(URL, client=client, chunk_size=2000)

    assert content.provider == "notion"
    assert content.title == "Menu Lumi"
    assert content.parts[0].name == "Sản phẩm" and content.parts[0].rows == 2
    text = content.text
    assert "# Đồ uống" in text
    assert "- Trà đào: 45.000đ" in text
    assert "Ít ngọt được" in text
    # A date mention reads as a date; a link to another page is dropped.
    assert "Mở cửa từ 04/01/2027 tại quận 1" in text
    assert "Size: M | Giá: 150.000đ" in text
    assert "Trang: Chính sách đổi trả\nĐổi trong 7 ngày." in text
    # The title comes first, then the view's order; people are left out.
    assert "Tên: Áo 0 | Giá: 150000 | Còn hàng: Có" in text
    assert "Người tạo" not in text
    # A field hidden in the view stays out.
    assert "Giá vốn" not in text
    assert "Đã xóa" not in text
    assert {doc.metadata.get("sheet") for doc in content.documents} >= {"Sản phẩm"}


async def test_a_page_that_is_not_published_is_not_shared():
    hidden = {ROOT: {ROOT: {"value": {"role": "none"}}}}
    async with _client(pages=hidden) as client:
        with pytest.raises(ValueError, match=LINK_NOT_SHARED):
            await read_link(URL, client=client)
    async with _client(pages={}) as client:
        with pytest.raises(ValueError, match=LINK_NOT_SHARED):
            await read_link(URL, client=client)


async def test_a_database_over_the_row_cap_is_refused(monkeypatch):
    monkeypatch.setattr(notion, "LINK_MAX_ROWS", 3)
    async with _client(rows=4) as client:
        with pytest.raises(ValueError, match=LINK_TOO_MANY_ROWS):
            await read_link(URL, client=client)


async def test_subpages_stop_at_the_page_budget(monkeypatch):
    monkeypatch.setattr(notion, "_MAX_PAGES", 1)
    calls: list = []
    async with _client(calls=calls) as client:
        content = await read_link(URL, client=client)
    assert "Đổi trong 7 ngày" not in content.text
    assert [body["pageId"] for path, body in calls if path.endswith("loadPageChunk")] == [ROOT]


@pytest.mark.skipif(not os.getenv("LIVE_LINK_TESTS"), reason="calls notion.so; set LIVE_LINK_TESTS=1")
async def test_live_public_notion_page():
    # A public test page kept by the react-notion-x project.
    content = await read_link(
        "https://www.notion.so/Notion-Kit-Test-Suite-067dd719a912471ea9a3ac10710e7fdf"
    )
    assert content.title == "Notion Kit Test Suite"
    assert content.words > 100
    assert content.parts


async def test_a_broken_reader_alerts_once_a_day(monkeypatch):
    from eccho_ai.modules.rag import links

    sent: list = []
    monkeypatch.setattr(links, "_REPORTED", {})
    monkeypatch.setattr(links.sentry_sdk, "capture_exception", sent.append)
    broken = httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(500)))
    async with broken:
        for _ in range(2):
            with pytest.raises(httpx.HTTPStatusError):
                await read_link(URL, client=broken)
    assert len(sent) == 1


async def test_a_refused_subpage_or_database_fails_instead_of_dropping_it():
    for refused in ({SUB}, {"queryCollection"}):
        async with _client(refused=refused) as client:
            with pytest.raises(httpx.HTTPStatusError):
                await read_link(URL, client=client)


async def test_the_whole_read_has_one_deadline(monkeypatch):
    import asyncio

    from eccho_ai.modules.rag import links

    monkeypatch.setattr(links, "_REPORTED", {})
    monkeypatch.setattr(links.sentry_sdk, "capture_exception", lambda _exc: None)

    async def slow(_request):
        await asyncio.sleep(0.05)
        return httpx.Response(200, json={"cursor": {"stack": ["more"]}, "recordMap": {"block": PAGES[ROOT]}})

    async with httpx.AsyncClient(transport=httpx.MockTransport(slow)) as client:
        with pytest.raises(TimeoutError):
            await read_link(URL, client=client, timeout=0.2)
