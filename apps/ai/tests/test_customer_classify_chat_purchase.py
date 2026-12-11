"""Sales that close in chat, from POST /api/customer/classify.

Many shops sell in the chat itself: the customer says "ok chị lấy 2 hộp",
sends an address or says they paid, and no tool places the order. The
classifier points at that customer message and says whether it is sure.
apps/api records a sure sale as bought, and keeps an unsure one for staff to
confirm with one tap. A chat can close several orders (one for the customer,
one for a friend) and a repeat order later: each is its own item.
"""

from __future__ import annotations

from typing import Any

import pytest

from eccho_ai.modules.customer import routers as customer_router_module
from eccho_ai.modules.customer.models import (
    ChatPurchase,
    ClassifyResponse,
    Purchase,
)


class _FakeStructured:
    def __init__(self, returns: Any) -> None:
        self._returns = returns

    async def ainvoke(self, _messages: Any) -> Any:
        return self._returns


class _FakeLLM:
    def __init__(self, structured: _FakeStructured) -> None:
        self._structured = structured

    def with_structured_output(self, _schema: type) -> _FakeStructured:
        return self._structured


@pytest.fixture
def answer(monkeypatch):
    """The model answers with this response."""

    def _apply(response: ClassifyResponse) -> None:
        fake = _FakeLLM(_FakeStructured(response))
        monkeypatch.setattr(
            customer_router_module, "build_chat_model", lambda *_a, **_kw: fake
        )

    return _apply


BODY = {
    "customer_id": "cust-1",
    "conversation_id": "conv-1",
    "recent_messages": [
        {"role": "user", "text": "serum B5 bao nhiêu em", "ts": "2026-12-10T07:00:00Z"},
        {"role": "operator", "text": "Dạ 350k một hộp ạ", "ts": "2026-12-10T07:01:00Z"},
        {"role": "user", "text": "ok chị lấy 2 hộp nha em", "ts": "2026-12-10T12:05:00Z"},
    ],
    "product_groups": [{"id": "pg-serum", "name": "Serum"}],
}


async def _found(async_client, body: dict[str, Any] = BODY) -> list[dict[str, Any]]:
    resp = await async_client.post("/api/customer/classify", json=body)
    assert resp.status_code == 200
    return resp.json()["data"]["chat_purchases"]


async def test_a_customer_taking_the_product_comes_back_with_its_group(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchases=[
                ChatPurchase(
                    message_index=2,
                    quote="ok chị lấy 2 hộp nha em",
                    summary="Serum B5 x2",
                    product_group="serum",
                    sure=True,
                )
            ]
        )
    )

    assert await _found(async_client) == [
        {
            "message_index": 2,
            "order_no": 1,
            "sure": True,
            "quote": "ok chị lấy 2 hộp nha em",
            "summary": "Serum B5 x2",
            "product_group": "Serum",
            "product_group_id": "pg-serum",
        }
    ]


async def test_one_message_can_close_an_order_for_a_friend_too(async_client, answer):
    body = {
        **BODY,
        "recent_messages": [
            *BODY["recent_messages"][:2],
            {
                "role": "user",
                "text": "chị lấy 1 hộp, gửi thêm 1 hộp cho bạn chị ở Huế nha",
                "ts": "2026-12-10T12:05:00Z",
            },
        ],
    }
    answer(
        ClassifyResponse(
            chat_purchases=[
                ChatPurchase(message_index=2, order_no=1, summary="Serum B5 x1"),
                ChatPurchase(message_index=2, order_no=2, summary="Serum B5 x1 gửi Huế"),
                # The same order twice counts once.
                ChatPurchase(message_index=2, order_no=2, summary="Serum B5 x1 gửi Huế"),
            ]
        )
    )

    found = await _found(async_client, body)
    assert [(p["message_index"], p["order_no"], p["summary"]) for p in found] == [
        (2, 1, "Serum B5 x1"),
        (2, 2, "Serum B5 x1 gửi Huế"),
    ]


async def test_a_repeat_order_later_in_the_chat_is_its_own(async_client, answer):
    body = {
        **BODY,
        "recent_messages": [
            *BODY["recent_messages"],
            {"role": "bot", "text": "Dạ em lên đơn ạ", "ts": "2026-12-10T12:06:00Z"},
            {"role": "user", "text": "em ơi chị lấy thêm 2 hộp nữa nhé", "ts": "2027-01-08T03:00:00Z"},
        ],
    }
    answer(
        ClassifyResponse(
            chat_purchases=[
                ChatPurchase(message_index=2, summary="Serum B5 x2", sure=True),
                ChatPurchase(message_index=4, summary="Serum B5 x2", sure=True),
            ]
        )
    )

    found = await _found(async_client, body)
    assert [p["message_index"] for p in found] == [2, 4]


async def test_not_sure_unless_the_model_says_so(async_client, answer):
    answer(ClassifyResponse(chat_purchases=[ChatPurchase(message_index=2, summary="x")]))

    found = await _found(async_client)
    assert found[0]["sure"] is False


async def test_it_must_point_at_a_customer_message(async_client, answer):
    # #1 is staff, #7 is no message: staff saying "chốt đơn" is not the
    # customer buying.
    answer(
        ClassifyResponse(
            chat_purchases=[
                ChatPurchase(message_index=index, summary="x") for index in (1, 7, -1)
            ]
        )
    )
    assert await _found(async_client) == []


async def test_an_order_number_below_one_counts_as_the_first(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchases=[ChatPurchase(message_index=2, order_no=0, summary="x")]
        )
    )

    assert (await _found(async_client))[0]["order_no"] == 1


async def test_an_unknown_group_is_left_empty(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchases=[
                ChatPurchase(
                    message_index=2, summary="Serum B5 x2", product_group="Kem dưỡng"
                )
            ]
        )
    )

    found = (await _found(async_client))[0]
    assert found["product_group"] == ""
    assert found["product_group_id"] is None


async def test_empty_quote_and_summary_fall_back_to_the_message(async_client, answer):
    answer(ClassifyResponse(chat_purchases=[ChatPurchase(message_index=2)]))

    found = (await _found(async_client))[0]
    assert found["quote"] == "ok chị lấy 2 hộp nha em"
    assert found["summary"] == "ok chị lấy 2 hộp nha em"


async def test_quote_and_summary_are_capped(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchases=[
                ChatPurchase(message_index=2, quote="q" * 400, summary="  " + "s" * 300)
            ]
        )
    )

    found = (await _found(async_client))[0]
    assert found["quote"] == "q" * 200
    assert found["summary"] == "s" * 120


async def test_at_most_ten_come_back(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchases=[
                ChatPurchase(message_index=2, order_no=n, summary=f"x{n}")
                for n in range(1, 15)
            ]
        )
    )

    assert len(await _found(async_client)) == 10


def _with_order_tool(ts: str) -> dict[str, Any]:
    return {
        **BODY,
        "tool_calls": [
            {
                "name": "create_order",
                "input": "{}",
                "output": '{"code": "DH-12", "status": "confirmed"}',
                "ts": ts,
            }
        ],
    }


async def test_a_sale_a_tool_placed_is_not_also_a_chat_purchase(async_client, answer):
    # The bot placed it right after the customer's message: the tool call
    # already records it as bought.
    answer(
        ClassifyResponse(
            purchases=[Purchase(tool_call_index=0, code="DH-12", summary="Serum B5 x2")],
            chat_purchases=[ChatPurchase(message_index=2, summary="Serum B5 x2")],
        )
    )

    assert await _found(async_client, _with_order_tool("2026-12-10T12:06:00Z")) == []


async def test_a_tool_order_before_the_message_leaves_the_chat_sale(async_client, answer):
    # The tool placed an earlier order; the customer then closed another
    # one in chat.
    answer(
        ClassifyResponse(
            purchases=[Purchase(tool_call_index=0, code="DH-12", summary="Serum B5 x1")],
            chat_purchases=[ChatPurchase(message_index=2, summary="Serum B5 x2")],
        )
    )

    found = await _found(async_client, _with_order_tool("2026-12-10T07:30:00Z"))
    assert [p["message_index"] for p in found] == [2]


async def test_none_by_default(async_client, answer):
    answer(ClassifyResponse())

    assert await _found(async_client) == []


def test_a_malformed_chat_purchase_costs_only_itself():
    resp = ClassifyResponse.model_validate(
        {
            "profile_summary": "x",
            "chat_purchases": [{"summary": "no index"}, {"message_index": 2}],
        }
    )

    assert resp.profile_summary == "x"
    assert [p.message_index for p in resp.chat_purchases] == [2]


def test_system_prompt_asks_for_each_sale_closed_in_chat():
    prompt = customer_router_module.SYSTEM_PROMPT

    assert "`chat_purchases`" in prompt
    assert "`order_no`" in prompt
    assert "`sure`" in prompt
    assert "[user]" in prompt
