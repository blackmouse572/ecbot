"""Airtable shared views, read the way the shared-view page loads them."""
from __future__ import annotations

import json
import os

import httpx
import pytest

from eccho_ai.modules.rag.constants import LINK_NOT_SHARED, LINK_TOO_MANY_ROWS
from eccho_ai.modules.rag.links import airtable, detect_link, read_link

APP = "appLumiShop000001"
SHARE = "shrLumiMenu000001"
VIEW = "viwLumiMenu000001"
URL = f"https://airtable.com/{APP}/{SHARE}/tblLumiMenu000001?backgroundColor=blue"
DATA_PATH = (
    f"/v0.3/view/{VIEW}/readSharedViewData?stringifiedObjectParams="
    "%7B%22shouldUseNestedResponseFormat%22%3Atrue%2C%22allowMsgpackOfResult%22%3Atrue%7D"
    "&requestId=req1&accessPolicy=%7B%22signature%22%3A%22abc%22%7D"
)
PAGE = (
    "<script>var urlWithParams = "
    + json.dumps(DATA_PATH).replace("/", "\\u002F")
    + ";</script>"
)


def _table(rows: int = 2) -> dict:
    columns = [
        {"id": "fldName", "name": "Tên", "type": "text"},
        {"id": "fldPrice", "name": "Giá", "type": "number"},
        {
            "id": "fldSize",
            "name": "Size",
            "type": "multiSelect",
            "typeOptions": {"choices": {"selM": {"name": "M"}, "selL": {"name": "L"}}},
        },
        {"id": "fldStock", "name": "Còn hàng", "type": "checkbox"},
        {"id": "fldFrom", "name": "Từ ngày", "type": "date", "typeOptions": {"isDateTime": False}},
        {"id": "fldShop", "name": "Chi nhánh", "type": "foreignKey"},
        {"id": "fldPhoto", "name": "Ảnh", "type": "multipleAttachment"},
        {"id": "fldSecret", "name": "Giá vốn", "type": "number"},
    ]
    records = [
        {
            "id": f"rec{i}",
            "cellValuesByColumnId": {
                "fldName": f"Áo {i}",
                "fldPrice": 150000.0,
                "fldSize": ["selM", "selL"],
                "fldStock": True,
                "fldFrom": "2027-01-04T00:00:00.000Z",
                "fldShop": [{"foreignRowId": "recA", "foreignRowDisplayName": "Quận 1"}],
                "fldPhoto": [{"url": "https://dl.airtable.com/a.jpg"}],
                "fldSecret": 90000,
            },
        }
        for i in range(rows)
    ]
    return {
        "name": "Sản phẩm",
        "columns": columns,
        "rows": records,
        "views": [
            {
                "id": VIEW,
                "name": "Đang bán",
                "columnOrder": [
                    {"columnId": c["id"], "visibility": c["id"] != "fldSecret"} for c in columns
                ],
                "rowOrder": [{"rowId": r["id"], "visibility": True} for r in reversed(records)],
            }
        ],
    }


def _client(page_status: int = 200, rows: int = 2, seen: list | None = None) -> httpx.AsyncClient:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.url.host == "airtable.com"
        if seen is not None:
            seen.append(request)
        if request.url.path == f"/{SHARE}":
            return httpx.Response(302, headers={"location": f"https://airtable.com/{APP}/{SHARE}"})
        if request.url.path == f"/{APP}/{SHARE}":
            return httpx.Response(page_status, text=PAGE if page_status == 200 else "")
        if request.url.path.endswith("/readSharedViewData"):
            return httpx.Response(200, json={"data": {"table": _table(rows)}})
        return httpx.Response(404)

    return httpx.AsyncClient(transport=httpx.MockTransport(handler))


def test_detect_link_finds_the_share():
    assert detect_link(URL) == ("airtable", SHARE)
    assert detect_link(f"https://airtable.com/{SHARE}") == ("airtable", SHARE)
    assert detect_link(f"https://airtable.com/embed/{APP}/{SHARE}") == ("airtable", SHARE)
    assert detect_link(f"https://airtable.com/{APP}/tblLumiMenu000001") is None
    assert detect_link(f"https://airtable.com.evil.com/{SHARE}") is None


async def test_reads_the_view_as_labelled_rows():
    seen: list = []
    async with _client(seen=seen) as client:
        content = await read_link(URL, client=client, chunk_size=2000)

    assert content.provider == "airtable"
    assert content.title == "Sản phẩm (Đang bán)"
    assert [(p.name, p.rows) for p in content.parts] == [("Sản phẩm (Đang bán)", 2)]
    lines = content.text.splitlines()
    assert lines[0] == "Bảng: Sản phẩm (Đang bán)"
    # The view's row order; hidden fields, photos and unticked boxes left out.
    assert lines[1] == (
        "Tên: Áo 1 | Giá: 150000 | Size: M, L | Còn hàng: Có | Từ ngày: 04/01/2027 | Chi nhánh: Quận 1"
    )
    assert "Giá vốn" not in content.text
    data = next(r for r in seen if r.url.path.endswith("readSharedViewData"))
    # JSON, not msgpack, and the app id from the share page's address.
    assert "allowMsgpackOfResult%22%3Afalse" in str(data.url)
    assert data.headers["x-airtable-application-id"] == APP


async def test_a_share_that_was_turned_off_is_not_shared():
    async with _client(page_status=404) as client:
        with pytest.raises(ValueError, match=LINK_NOT_SHARED):
            await read_link(URL, client=client)


async def test_a_view_over_the_row_cap_is_refused(monkeypatch):
    monkeypatch.setattr(airtable, "LINK_MAX_ROWS", 1)
    async with _client(rows=2) as client:
        with pytest.raises(ValueError, match=LINK_TOO_MANY_ROWS):
            await read_link(URL, client=client)


@pytest.mark.skipif(not os.getenv("LIVE_LINK_TESTS"), reason="calls airtable.com; set LIVE_LINK_TESTS=1")
async def test_live_public_airtable_view():
    # A public list of conference calls for papers (coderanger/cfp-scraper).
    content = await read_link("https://airtable.com/shrBMFY4CSpSRGmAs")
    assert content.provider == "airtable"
    assert content.parts


def test_a_filtered_view_keeps_only_its_own_rows():
    table = _table(rows=3)
    view = table["views"][0]
    view["rowOrder"] = [{"rowId": "rec0", "visibility": True}, {"rowId": "rec1", "visibility": False}]
    _name, lines = airtable.table_lines(table, view_id=VIEW)
    assert [line.split(" | ")[0] for line in lines] == ["Tên: Áo 0"]

    view["rowOrder"] = []
    assert airtable.table_lines(table, view_id=VIEW)[1] == []
