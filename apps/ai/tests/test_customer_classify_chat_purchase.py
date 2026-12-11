"""Sales that close in chat, from POST /api/customer/classify.

Many shops sell in the chat itself: the customer says "ok chị lấy 2 hộp",
sends an address or says they paid, and no tool places the order. The
classifier points at that customer message and says whether it is sure.
apps/api records a sure sale as bought, and keeps an unsure one for staff to
confirm with one tap.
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


async def _found(async_client, body: dict[str, Any] = BODY) -> dict[str, Any] | None:
    resp = await async_client.post("/api/customer/classify", json=body)
    assert resp.status_code == 200
    return resp.json()["data"]["chat_purchase"]


async def test_a_customer_taking_the_product_comes_back_with_its_group(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchase=ChatPurchase(
                message_index=2,
                quote="ok chị lấy 2 hộp nha em",
                summary="Serum B5 x2",
                product_group="serum",
                sure=True,
            )
        )
    )

    assert await _found(async_client) == {
        "message_index": 2,
        "sure": True,
        "quote": "ok chị lấy 2 hộp nha em",
        "summary": "Serum B5 x2",
        "product_group": "Serum",
        "product_group_id": "pg-serum",
    }


async def test_not_sure_unless_the_model_says_so(async_client, answer):
    answer(ClassifyResponse(chat_purchase=ChatPurchase(message_index=2, summary="x")))

    found = await _found(async_client)
    assert found is not None
    assert found["sure"] is False


async def test_it_must_point_at_a_customer_message(async_client, answer):
    # #1 is staff, #7 is no message: staff saying "chốt đơn" is not the
    # customer buying.
    for index in (1, 7, -1):
        answer(
            ClassifyResponse(
                chat_purchase=ChatPurchase(message_index=index, summary="x")
            )
        )
        assert await _found(async_client) is None


async def test_an_unknown_group_is_left_empty(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchase=ChatPurchase(
                message_index=2, summary="Serum B5 x2", product_group="Kem dưỡng"
            )
        )
    )

    found = await _found(async_client)
    assert found is not None
    assert found["product_group"] == ""
    assert found["product_group_id"] is None


async def test_empty_quote_and_summary_fall_back_to_the_message(async_client, answer):
    answer(ClassifyResponse(chat_purchase=ChatPurchase(message_index=2)))

    found = await _found(async_client)
    assert found is not None
    assert found["quote"] == "ok chị lấy 2 hộp nha em"
    assert found["summary"] == "ok chị lấy 2 hộp nha em"


async def test_quote_and_summary_are_capped(async_client, answer):
    answer(
        ClassifyResponse(
            chat_purchase=ChatPurchase(
                message_index=2, quote="q" * 400, summary="  " + "s" * 300
            )
        )
    )

    found = await _found(async_client)
    assert found is not None
    assert found["quote"] == "q" * 200
    assert found["summary"] == "s" * 120


async def test_a_sale_a_tool_placed_is_not_also_a_chat_purchase(async_client, answer):
    # The tool call already records it as bought.
    body = {
        **BODY,
        "tool_calls": [
            {
                "name": "create_order",
                "input": "{}",
                "output": '{"code": "DH-12", "status": "confirmed"}',
                "ts": "2026-12-10T12:06:00Z",
            }
        ],
    }
    answer(
        ClassifyResponse(
            purchases=[Purchase(tool_call_index=0, code="DH-12", summary="Serum B5 x2")],
            chat_purchase=ChatPurchase(message_index=2, summary="Serum B5 x2"),
        )
    )

    assert await _found(async_client, body) is None


async def test_none_by_default(async_client, answer):
    answer(ClassifyResponse())

    assert await _found(async_client) is None


def test_a_malformed_chat_purchase_costs_only_itself():
    resp = ClassifyResponse.model_validate(
        {"profile_summary": "x", "chat_purchase": {"summary": "no index"}}
    )

    assert resp.profile_summary == "x"
    assert resp.chat_purchase is None


def test_system_prompt_asks_for_sales_closed_in_chat():
    prompt = customer_router_module.SYSTEM_PROMPT

    assert "`chat_purchase`" in prompt
    assert "`sure`" in prompt
    assert "[user]" in prompt
