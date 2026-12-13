"""Unanswered questions from POST /api/customer/classify.

The classifier reports the customer's questions about the shop that the bot
could not answer, so the owner can add the answer to the agent's knowledge
from the dashboard ("Thiếu kiến thức"). A question must point at a customer
message: the bot's own words never count.
"""

from __future__ import annotations

from typing import Any

import pytest

from eccho_ai.modules.customer import routers as customer_router_module
from eccho_ai.modules.customer.models import ClassifyResponse, UnansweredQuestion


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
    """The model answers with these unanswered questions."""

    def _apply(*questions: UnansweredQuestion) -> None:
        fake = _FakeLLM(
            _FakeStructured(ClassifyResponse(unanswered_questions=list(questions)))
        )
        monkeypatch.setattr(
            customer_router_module, "build_chat_model", lambda *_a, **_kw: fake
        )

    return _apply


BODY = {
    "customer_id": "cust-1",
    "conversation_id": "conv-1",
    "recent_messages": [
        {"role": "user", "text": "Shop có giao ra Phú Quốc không ạ?", "ts": "2026-12-10T10:12:00Z"},
        {"role": "bot", "text": "Dạ em chưa có thông tin này ạ.", "ts": "2026-12-10T10:12:05Z"},
        {"role": "user", "text": "Còn size M không?", "ts": "2026-12-10T10:13:00Z"},
    ],
}


async def _questions(async_client, body: dict[str, Any] = BODY) -> list[dict[str, Any]]:
    resp = await async_client.post("/api/customer/classify", json=body)
    assert resp.status_code == 200
    return resp.json()["data"]["unanswered_questions"]


async def test_an_unanswered_question_comes_back(async_client, answer):
    answer(UnansweredQuestion(message_index=0, question="Shop có giao hàng ra Phú Quốc không?"))

    assert await _questions(async_client) == [
        {"message_index": 0, "question": "Shop có giao hàng ra Phú Quốc không?"}
    ]


async def test_a_question_must_point_at_a_customer_message(async_client, answer):
    # #1 is the bot's line, #7 and -1 are no message at all.
    answer(
        UnansweredQuestion(message_index=1, question="a"),
        UnansweredQuestion(message_index=7, question="b"),
        UnansweredQuestion(message_index=-1, question="c"),
    )

    assert await _questions(async_client) == []


async def test_blank_and_repeated_questions_are_dropped(async_client, answer):
    answer(
        UnansweredQuestion(message_index=0, question="   "),
        UnansweredQuestion(message_index=0, question="Ship ra Phú Quốc không?"),
        UnansweredQuestion(message_index=2, question=" ship ra phú quốc KHÔNG? "),
    )

    assert await _questions(async_client) == [
        {"message_index": 0, "question": "Ship ra Phú Quốc không?"}
    ]


async def test_questions_are_capped_in_length_and_count(async_client, answer):
    answer(
        UnansweredQuestion(message_index=0, question="q" * 400),
        *[UnansweredQuestion(message_index=2, question=f"câu {n}?") for n in range(10)],
    )

    questions = await _questions(async_client)
    assert len(questions) == 5
    assert questions[0]["question"] == "q" * 200


def test_a_malformed_question_costs_only_itself():
    resp = ClassifyResponse.model_validate(
        {
            "profile_summary": "x",
            "unanswered_questions": [
                {"message_index": 0, "question": "ok?"},
                {"question": "no index"},
                "not an object",
            ],
        }
    )

    assert [q.question for q in resp.unanswered_questions] == ["ok?"]


def test_system_prompt_asks_for_unanswered_questions():
    prompt = customer_router_module.SYSTEM_PROMPT

    assert "`unanswered_questions`" in prompt
    assert "[user]" in prompt
