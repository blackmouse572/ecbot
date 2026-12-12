"""The phone number from POST /api/customer/classify.

When the customer typed their phone number in the chat, the classifier hands
it back so apps/api can save it on a customer who has none. The number must
be in one of the customer's own messages: never one the bot or staff wrote,
and never one the model made up.
"""

from __future__ import annotations

from typing import Any

import pytest

from eccho_ai.modules.customer import routers as customer_router_module
from eccho_ai.modules.customer.contact import check_phone
from eccho_ai.modules.customer.models import ClassifyRequest, ClassifyResponse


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
    """The model answers with this phone number."""

    def _apply(phone: str) -> None:
        fake = _FakeLLM(_FakeStructured(ClassifyResponse(phone=phone)))
        monkeypatch.setattr(
            customer_router_module, "build_chat_model", lambda *_a, **_kw: fake
        )

    return _apply


BODY = {
    "customer_id": "cust-1",
    "conversation_id": "conv-1",
    "recent_messages": [
        {"role": "user", "text": "ship giúp em nha", "ts": "2026-12-01T12:00:00Z"},
        {"role": "bot", "text": "Dạ cho em xin số điện thoại ạ", "ts": "2026-12-01T12:00:10Z"},
        {"role": "user", "text": "sđt em 0901 234 567 nha", "ts": "2026-12-01T12:01:00Z"},
        {"role": "operator", "text": "Hotline shop 0283 999 888", "ts": "2026-12-01T12:02:00Z"},
    ],
}


async def _phone(async_client, body: dict[str, Any] = BODY) -> str:
    resp = await async_client.post("/api/customer/classify", json=body)
    assert resp.status_code == 200
    return resp.json()["data"]["phone"]


async def test_the_number_the_customer_typed_comes_back(async_client, answer):
    answer("0901 234 567")

    assert await _phone(async_client) == "0901234567"


async def test_a_plus_and_country_code_are_kept(async_client, answer):
    answer("+84 901 234 567")
    body = {
        **BODY,
        "recent_messages": [
            {"role": "user", "text": "số mình +84 901 234 567", "ts": "2026-12-01T12:01:00Z"},
        ],
    }

    assert await _phone(async_client, body) == "+84901234567"


async def test_a_number_only_staff_wrote_is_dropped(async_client, answer):
    answer("0283999888")

    assert await _phone(async_client) == ""


async def test_a_number_nobody_wrote_is_dropped(async_client, answer):
    answer("0912345678")

    assert await _phone(async_client) == ""


async def test_too_short_to_be_a_phone_is_dropped(async_client, answer):
    answer("1234")
    body = {
        **BODY,
        "recent_messages": [
            {"role": "user", "text": "mã đơn 1234", "ts": "2026-12-01T12:01:00Z"},
        ],
    }

    assert await _phone(async_client, body) == ""


async def test_no_number_by_default(async_client, answer):
    answer("")

    assert await _phone(async_client) == ""


def _said(text: str) -> ClassifyRequest:
    return ClassifyRequest.model_validate(
        {
            **BODY,
            "recent_messages": [
                {"role": "user", "text": text, "ts": "2026-12-01T12:01:00Z"},
            ],
        }
    )


def test_a_piece_of_a_longer_number_is_dropped():
    assert check_phone(_said("đơn 1234567890123 em đổi"), "1234567890") == ""


def test_a_number_missing_its_leading_zero_is_dropped():
    assert check_phone(_said("sđt em 0901234567 nha"), "901234567") == ""


def test_the_number_is_found_next_to_other_numbers():
    said = _said("sđt em 0901.234.567 2 hộp nha")

    assert check_phone(said, "0901 234 567") == "0901234567"


def test_a_phone_sent_as_a_number_costs_only_the_phone():
    answer = ClassifyResponse.model_validate(
        {"tags_to_add": ["vip"], "phone": 901234567}
    )

    assert answer.phone == ""
    assert answer.tags_to_add == ["vip"]


def test_system_prompt_asks_for_the_customers_own_number():
    prompt = customer_router_module.SYSTEM_PROMPT

    assert "`phone`" in prompt
    assert "[user]" in prompt.split("`phone`", 1)[1]
