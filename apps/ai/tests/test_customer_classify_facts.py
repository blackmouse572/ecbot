"""Remembered facts ("Ghi nhớ") from POST /api/customer/classify.

The classifier returns `fact_changes` against the customer's current facts:
add a lasting fact the customer said, update one that changed, remove one
the customer said no longer holds. Each change points at a customer message.
A fact staff wrote or edited is locked: the classifier never touches it, and
never adds back a fact staff deleted.
"""

from __future__ import annotations

from typing import Any

import pytest

from eccho_ai.modules.customer import routers as customer_router_module
from eccho_ai.modules.customer.models import ClassifyResponse, FactChange


class _FakeStructured:
    def __init__(self, returns: Any) -> None:
        self._returns = returns
        self.messages: Any = None

    async def ainvoke(self, messages: Any) -> Any:
        self.messages = messages
        return self._returns


class _FakeLLM:
    def __init__(self, structured: _FakeStructured) -> None:
        self._structured = structured

    def with_structured_output(self, _schema: type) -> _FakeStructured:
        return self._structured


@pytest.fixture
def answer(monkeypatch):
    """The model answers with these fact changes; returns the fake to read the prompt."""

    def _apply(*changes: FactChange) -> _FakeStructured:
        structured = _FakeStructured(ClassifyResponse(fact_changes=list(changes)))
        fake = _FakeLLM(structured)
        monkeypatch.setattr(
            customer_router_module, "build_chat_model", lambda *_a, **_kw: fake
        )
        return structured

    return _apply


BODY: dict[str, Any] = {
    "customer_id": "cust-1",
    "conversation_id": "conv-1",
    "recent_messages": [
        {"role": "user", "text": "Bé nhà mình dị ứng đậu phộng nha shop", "ts": "2026-12-10T10:12:00Z"},
        {"role": "bot", "text": "Dạ em ghi nhận ạ.", "ts": "2026-12-10T10:12:05Z"},
        {"role": "user", "text": "Giờ mình ăn cay được rồi, không cần kiêng nữa", "ts": "2026-12-10T10:13:00Z"},
    ],
    "current_facts": [
        {"id": "f-spicy", "kind": "PREFERENCE", "text": "Không ăn cay"},
        {"id": "f-staff", "kind": "COMPANION", "text": "Hay đi cùng mẹ", "locked": True},
    ],
    "removed_facts": ["Thích ngồi ngoài trời"],
}


async def _changes(async_client, body: dict[str, Any] = BODY) -> list[dict[str, Any]]:
    resp = await async_client.post("/api/customer/classify", json=body)
    assert resp.status_code == 200
    return resp.json()["data"]["fact_changes"]


async def test_a_new_fact_comes_back(async_client, answer):
    answer(FactChange(action="add", kind="ALLERGY_DIET", text="Con bị dị ứng đậu phộng", message_index=0))

    assert await _changes(async_client) == [
        {
            "action": "add",
            "fact_id": "",
            "kind": "ALLERGY_DIET",
            "text": "Con bị dị ứng đậu phộng",
            "message_index": 0,
        }
    ]


async def test_update_and_remove_point_at_a_current_fact(async_client, answer):
    answer(
        FactChange(action="remove", fact_id="f-spicy", message_index=2),
        FactChange(action="update", fact_id="f-unknown", kind="OTHER", text="x", message_index=2),
    )

    assert await _changes(async_client) == [
        {"action": "remove", "fact_id": "f-spicy", "kind": "PREFERENCE", "text": "Không ăn cay", "message_index": 2}
    ]


async def test_an_update_without_kind_keeps_the_current_kind(async_client, answer):
    body = {
        **BODY,
        "current_facts": [
            {"id": "f-nut", "kind": "ALLERGY_DIET", "text": "Dị ứng đậu phộng"},
            {"id": "f-spicy", "kind": "PREFERENCE", "text": "Không ăn cay"},
        ],
    }
    answer(FactChange(action="update", fact_id="f-nut", text="Dị ứng đậu phộng và hạt điều", message_index=0))

    assert await _changes(async_client, body) == [
        {
            "action": "update",
            "fact_id": "f-nut",
            "kind": "ALLERGY_DIET",
            "text": "Dị ứng đậu phộng và hạt điều",
            "message_index": 0,
        }
    ]


async def test_an_update_never_copies_another_fact_or_restates_itself(async_client, answer):
    body = {
        **BODY,
        "current_facts": [
            {"id": "f-nut", "kind": "ALLERGY_DIET", "text": "Dị ứng đậu phộng"},
            {"id": "f-spicy", "kind": "PREFERENCE", "text": "Không ăn cay"},
        ],
    }
    answer(
        FactChange(action="update", fact_id="f-spicy", text="dị ứng  đậu phộng", message_index=2),
        FactChange(action="update", fact_id="f-nut", text="Dị ứng đậu phộng", message_index=0),
    )

    assert await _changes(async_client, body) == []


async def test_a_staff_fact_is_never_touched(async_client, answer):
    answer(
        FactChange(action="update", fact_id="f-staff", kind="COMPANION", text="Đi cùng bố", message_index=2),
        FactChange(action="remove", fact_id="f-staff", message_index=2),
    )

    assert await _changes(async_client) == []


async def test_a_fact_staff_deleted_or_already_kept_is_not_added(async_client, answer):
    answer(
        FactChange(action="add", kind="PREFERENCE", text=" thích ngồi NGOÀI trời ", message_index=0),
        FactChange(action="add", kind="PREFERENCE", text="Không ăn cay", message_index=0),
        FactChange(action="add", kind="ALLERGY_DIET", text="Dị ứng đậu phộng", message_index=0),
        FactChange(action="add", kind="ALLERGY_DIET", text="dị ứng đậu phộng", message_index=0),
    )

    assert [c["text"] for c in await _changes(async_client)] == ["Dị ứng đậu phộng"]


async def test_a_change_must_point_at_a_customer_message(async_client, answer):
    # #1 is the bot's line, #9 is no message.
    answer(
        FactChange(action="add", kind="OTHER", text="a", message_index=1),
        FactChange(action="add", kind="OTHER", text="b", message_index=9),
    )

    assert await _changes(async_client) == []


async def test_blank_and_long_texts(async_client, answer):
    answer(
        FactChange(action="add", kind="OTHER", text="   ", message_index=0),
        FactChange(action="add", kind="OTHER", text="q" * 400, message_index=0),
    )

    changes = await _changes(async_client)
    assert [len(c["text"]) for c in changes] == [200]


async def test_adds_stop_at_ten_live_facts(async_client, answer):
    body = {
        **BODY,
        "current_facts": [
            {"id": f"f{n}", "kind": "OTHER", "text": f"fact {n}"} for n in range(9)
        ],
        "removed_facts": [],
    }
    answer(
        FactChange(action="remove", fact_id="f0", message_index=2),
        *[
            FactChange(action="add", kind="OTHER", text=f"new {n}", message_index=0)
            for n in range(5)
        ],
    )

    changes = await _changes(async_client, body)
    assert [c["action"] for c in changes] == ["remove", "add", "add"]


async def test_the_prompt_lists_current_facts_with_their_lock(async_client, answer):
    structured = answer()

    await _changes(async_client)

    prompt = structured.messages[1]["content"]
    assert "[f-spicy] (PREFERENCE) Không ăn cay" in prompt
    assert "[f-staff] (COMPANION, staff, never change) Hay đi cùng mẹ" in prompt
    assert "Thích ngồi ngoài trời" in prompt


def test_a_malformed_change_costs_only_itself():
    resp = ClassifyResponse.model_validate(
        {
            "profile_summary": "x",
            "fact_changes": [
                {"action": "add", "kind": "OTHER", "text": "ok", "message_index": 0},
                {"action": "rename", "message_index": 0},
                "not an object",
            ],
        }
    )

    assert [c.text for c in resp.fact_changes] == ["ok"]
