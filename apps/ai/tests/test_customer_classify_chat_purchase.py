"""Sales closed in chat from POST /api/customer/classify (chat_purchase).

Most shops take orders by hand in the chat, so no tool call shows the sale.
The classifier reports it as "clear" (a purchase) or "maybe" (staff confirm
it). It must point at a customer or staff message: the bot's own words never
count, and a tool call that placed the sale wins over it.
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
    def _apply(sale: ChatPurchase | None, purchases: list[Purchase] | None = None) -> None:
        fake = _FakeLLM(
            _FakeStructured(ClassifyResponse(chat_purchase=sale, purchases=purchases or []))
        )
        monkeypatch.setattr(customer_router_module, "build_chat_model", lambda *_a, **_kw: fake)

    return _apply


BODY = {
    "customer_id": "cust-1",
    "conversation_id": "conv-1",
    "recent_messages": [
        {"role": "user", "text": "ok chốt 2 hộp, Lan 0912345678, 12 Nguyễn Trãi", "ts": "2026-12-01T12:00:00Z"},
        {"role": "bot", "text": "Dạ em lên đơn rồi ạ", "ts": "2026-12-01T12:01:00Z"},
        {"role": "operator", "text": "Dạ đơn của chị đã xác nhận ạ", "ts": "2026-12-01T12:05:00Z"},
    ],
    "tool_calls": [
        {"name": "create_order", "input": "{}", "output": '{"code": "DH-1"}', "ts": "2026-12-01T12:00:30Z"},
    ],
}
NO_TOOLS = {**BODY, "tool_calls": []}


async def _sale(async_client, body: dict[str, Any] = NO_TOOLS) -> dict[str, Any] | None:
    resp = await async_client.post("/api/customer/classify", json=body)
    assert resp.status_code == 200
    return resp.json()["data"]["chat_purchase"]


async def test_a_sale_the_customer_closed_comes_back(async_client, answer):
    answer(ChatPurchase(message_index=0, confidence="clear", summary="  2 hộp serum  "))

    assert await _sale(async_client) == {
        "message_index": 0,
        "confidence": "clear",
        "summary": "2 hộp serum",
    }


async def test_staff_confirming_counts(async_client, answer):
    answer(ChatPurchase(message_index=2, confidence="maybe", summary="x"))

    assert (await _sale(async_client))["confidence"] == "maybe"


@pytest.mark.parametrize("index", [1, 3, -1])
async def test_the_bots_own_words_or_no_message_never_count(async_client, answer, index):
    answer(ChatPurchase(message_index=index, confidence="clear", summary="x"))

    assert await _sale(async_client) is None


async def test_a_tool_call_that_placed_the_sale_wins(async_client, answer):
    answer(
        ChatPurchase(message_index=0, confidence="clear", summary="x"),
        [Purchase(tool_call_index=0, code="DH-1", summary="Đơn DH-1")],
    )

    resp = await async_client.post("/api/customer/classify", json=BODY)
    data = resp.json()["data"]
    assert data["chat_purchase"] is None
    assert len(data["purchases"]) == 1


def test_a_malformed_sale_costs_only_itself():
    resp = ClassifyResponse.model_validate(
        {"profile_summary": "x", "chat_purchase": {"confidence": "surely"}}
    )

    assert resp.chat_purchase is None
    assert resp.profile_summary == "x"


def test_system_prompt_asks_for_chat_sales_from_customer_or_staff():
    prompt = customer_router_module.SYSTEM_PROMPT

    assert "`chat_purchase`" in prompt
    assert "The bot's own words never count" in prompt
