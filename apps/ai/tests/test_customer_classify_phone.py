"""The customer's own phone from POST /api/customer/classify (customer_phone).

Customers type their number to staff, who call them back. The classifier
returns it so apps/api can save it; it must point at a customer message that
really contains the number.
"""

from __future__ import annotations

from typing import Any

import pytest

from eccho_ai.modules.customer import routers as customer_router_module
from eccho_ai.modules.customer.models import ClassifyResponse, CustomerPhone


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
    def _apply(phone: CustomerPhone | dict | None) -> None:
        fake = _FakeLLM(_FakeStructured(ClassifyResponse(customer_phone=phone)))
        monkeypatch.setattr(customer_router_module, "build_chat_model", lambda *_a, **_kw: fake)

    return _apply


BODY = {
    "customer_id": "cust-1",
    "conversation_id": "conv-1",
    "recent_messages": [
        {"role": "operator", "text": "Chị để lại sđt, bên em gọi tư vấn ạ. Hotline 0981.30.32.39", "ts": "2026-12-01T12:00:00Z"},
        {"role": "user", "text": "da.so đt 0706 601 021.", "ts": "2026-12-01T12:01:00Z"},
        {"role": "bot", "text": "Dạ số của mình là 0706601021 đúng không ạ", "ts": "2026-12-01T12:02:00Z"},
    ],
}


async def _phone(async_client) -> dict[str, Any] | None:
    resp = await async_client.post("/api/customer/classify", json=BODY)
    assert resp.status_code == 200
    return resp.json()["data"]["customer_phone"]


async def test_the_customers_number_comes_back_as_digits(async_client, answer):
    answer(CustomerPhone(message_index=1, phone="0706 601 021"))

    assert await _phone(async_client) == {"message_index": 1, "phone": "0706601021"}


async def test_a_leading_plus_is_kept(async_client, answer):
    BODY["recent_messages"][1]["text"] = "my number +61 412 345 678"
    try:
        answer(CustomerPhone(message_index=1, phone="+61 412 345 678"))
        assert (await _phone(async_client))["phone"] == "+61412345678"
    finally:
        BODY["recent_messages"][1]["text"] = "da.so đt 0706 601 021."


@pytest.mark.parametrize("index", [0, 2, 7, -1])
async def test_only_a_customer_message_counts(async_client, answer, index):
    # The shop's hotline (operator) or the bot reading it back never counts.
    answer(CustomerPhone(message_index=index, phone="0981303239"))

    assert await _phone(async_client) is None


@pytest.mark.parametrize("phone", ["0912345678", "123", "0706 601 021 999 888 777"])
async def test_a_number_not_in_that_message_or_not_a_phone_is_dropped(async_client, answer, phone):
    answer(CustomerPhone(message_index=1, phone=phone))

    assert await _phone(async_client) is None


def test_a_malformed_answer_drops_only_the_phone():
    res = ClassifyResponse.model_validate(
        {"profile_summary": "ok", "customer_phone": {"phone": "0706601021"}}
    )

    assert res.customer_phone is None
    assert res.profile_summary == "ok"
