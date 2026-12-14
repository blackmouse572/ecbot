"""POST /api/chat/handover-brief: when a customer is handed to staff, a few
lines staff read instead of the whole chat (what the customer wants, what
they already gave, what the bot promised, what nobody answered yet). The LLM
is faked through `build_chat_model`."""

from __future__ import annotations

from typing import Any
from unittest.mock import patch

from eccho_ai.core.variables import AppVars
from eccho_ai.modules.chat import handover_brief
from eccho_ai.modules.chat.handover_brief import HandoverBrief


class _FakeLLM:
    def __init__(self, brief: HandoverBrief | Exception) -> None:
        self.brief = brief
        self.calls: list[Any] = []

    def with_structured_output(self, _schema: Any) -> _FakeLLM:
        return self

    async def ainvoke(self, messages: Any) -> HandoverBrief:
        self.calls.append(messages)
        if isinstance(self.brief, Exception):
            raise self.brief
        return self.brief


BODY = {
    "language": "vi",
    "reason": "tag:Đơn hàng mới",
    "messages": [
        {
            "role": "customer",
            "text": "Cho chị đổi đơn HX-4821 thành 3 bó, giao 17:00 nha",
        },
        {"role": "bot", "text": "Dạ em đã chuyển cho nhân viên đổi đơn giúp chị."},
        {"role": "customer", "text": "Thêm thiệp sinh nhật được không em?"},
    ],
}


def _use(monkeypatch, brief: HandoverBrief | Exception) -> _FakeLLM:
    llm = _FakeLLM(brief)
    monkeypatch.setattr(handover_brief, "build_chat_model", lambda **_kw: llm)
    return llm


async def test_returns_the_brief(async_client, monkeypatch):
    llm = _use(
        monkeypatch,
        HandoverBrief(
            needs=" Đổi đơn HX-4821 thành 3 bó, giao 17:00 hôm nay. ",
            given="Mã đơn HX-4821.",
            promised="Nhân viên sẽ đổi đơn.",
            unanswered=["Thêm thiệp sinh nhật được không?", "  "],
        ),
    )

    resp = await async_client.post("/api/chat/handover-brief", json=BODY)

    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["brief"] == {
        "needs": "Đổi đơn HX-4821 thành 3 bó, giao 17:00 hôm nay.",
        "given": "Mã đơn HX-4821.",
        "promised": "Nhân viên sẽ đổi đơn.",
        "unanswered": ["Thêm thiệp sinh nhật được không?"],
    }
    assert data["model"] == AppVars.CLASSIFIER_MODEL
    prompt = llm.calls[0][-1]["content"]
    assert "Customer: Thêm thiệp sinh nhật được không em?" in prompt
    assert "Bot: Dạ em đã chuyển" in prompt
    assert "Vietnamese" in llm.calls[0][0]["content"]


async def test_no_dashes_reach_staff(async_client, monkeypatch):
    _use(monkeypatch, HandoverBrief(needs="Đổi đơn — giao 17:00", unanswered=["A—B"]))

    data = (await async_client.post("/api/chat/handover-brief", json=BODY)).json()[
        "data"
    ]

    assert data["brief"]["needs"] == "Đổi đơn, giao 17:00"
    assert data["brief"]["unanswered"] == ["A, B"]


async def test_keeps_at_most_five_open_questions(async_client, monkeypatch):
    _use(monkeypatch, HandoverBrief(needs="x", unanswered=[f"q{i}" for i in range(8)]))

    data = (await async_client.post("/api/chat/handover-brief", json=BODY)).json()[
        "data"
    ]

    assert data["brief"]["unanswered"] == ["q0", "q1", "q2", "q3", "q4"]


async def test_a_failed_call_returns_no_brief(async_client, monkeypatch):
    _use(monkeypatch, RuntimeError("down"))

    with patch("sentry_sdk.capture_exception") as captured:
        resp = await async_client.post("/api/chat/handover-brief", json=BODY)

    assert resp.json()["data"]["brief"] is None
    captured.assert_called_once()


async def test_an_empty_brief_counts_as_none(async_client, monkeypatch):
    _use(monkeypatch, HandoverBrief())

    data = (await async_client.post("/api/chat/handover-brief", json=BODY)).json()[
        "data"
    ]

    assert data["brief"] is None


async def test_any_agent_language_is_named_for_the_model(async_client, monkeypatch):
    llm = _use(monkeypatch, HandoverBrief(needs="Changer la commande"))

    resp = await async_client.post(
        "/api/chat/handover-brief", json={**BODY, "language": "fr"}
    )

    assert resp.status_code == 200
    system = llm.calls[0][0]["content"]
    assert "the language with code fr" in system
    assert "Vietnamese" not in system
