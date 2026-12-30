"""`/decision/learn`: the agent builder learns a shop from its channels.

One model per step: DECISION_MODEL chooses and scores, WRITE_MODEL extracts
facts with quotes, a plain check drops a fact whose quote is not in its line,
WRITE_MODEL with reasoning looks again only at hard items, then writes the
greeting. The stream reports each step and what it spent.
"""

from __future__ import annotations

import json
from typing import Any

import pytest
from langchain_core.messages import AIMessage
from pydantic import SecretStr

from eccho_ai.core.variables import AppVars
from eccho_ai.modules.decision import learn_graph
from eccho_ai.modules.decision.learn_graph import format_sample, hard_items, quote_holds
from eccho_ai.modules.decision.learn_models import LearnedFact, LearnRequest

BODY: dict[str, Any] = {
    "sources": [
        {
            "id": "acc-1",
            "name": "Mộc Skincare",
            "platform": "MESSENGER",
            "messages": [
                {
                    "id": "p0",
                    "role": "profile",
                    "text": "Mỹ phẩm thiên nhiên. Mở cửa 8:00 đến 21:00.",
                },
                {
                    "id": "m0",
                    "role": "customer",
                    "chat": 0,
                    "text": "Ship bao nhiêu vậy shop, miễn phí luôn hả?",
                },
                {
                    "id": "m1",
                    "role": "shop",
                    "chat": 0,
                    "text": "Dạ ship 30.000đ chị nhé, đơn từ 500.000đ em miễn phí ạ 🌿",
                },
            ],
        }
    ],
    "questions": {
        "business_type": {
            "type": "choice",
            "instructions": "Which kind of business is it?",
            "criteria": {"beauty": "A beauty shop", "restaurant": "A restaurant"},
        },
        "goal__answer_faq": {
            "type": "noul",
            "instructions": "Should it answer questions?",
        },
    },
    "fields": {
        "opening_hours": "Which opening hours?",
        "delivery": "What about delivery?",
    },
    "greeting": "Greet a new customer and offer help.",
}


@pytest.fixture(autouse=True)
def _keys(monkeypatch):
    monkeypatch.setattr(AppVars, "OPENROUTER_API_KEY", SecretStr("sk-or-test"))
    monkeypatch.setattr(AppVars, "WRITE_MODEL", "deepseek/write")
    monkeypatch.setattr(AppVars, "DECISION_MODEL", "~typesafe/jev-latest")


class _Structured:
    def __init__(self, seen: dict[str, Any], replies: list[dict[str, Any]]):
        self.seen = seen
        self.replies = replies

    async def ainvoke(self, messages):
        self.seen.setdefault("prompts", []).append(messages)
        return self.replies.pop(0)


class _Model:
    def __init__(
        self,
        seen: dict[str, Any],
        replies: list[dict[str, Any]],
        kwargs: dict[str, Any],
    ):
        self.seen = seen
        self.replies = replies
        self.kwargs = kwargs

    def with_structured_output(self, schema):
        self.seen.setdefault("schemas", []).append(schema)
        self.seen.setdefault("structured_builds", []).append(self.kwargs)
        return _Structured(self.seen, self.replies)

    async def ainvoke(self, messages):
        self.seen["greeting_prompt"] = messages
        return AIMessage(content='"Dạ em chào chị, chị cần em tư vấn gì ạ? 🌿"')


@pytest.fixture
def models(monkeypatch):
    def _apply(decision: dict[str, Any], structured: list[dict[str, Any]]):
        seen: dict[str, Any] = {"builds": []}

        async def _decisions(payload):
            seen["decision_payload"] = payload
            return decision

        def _build(**kwargs):
            seen["builds"].append(kwargs)
            return _Model(seen, structured, kwargs)

        monkeypatch.setattr(learn_graph, "request_decisions", _decisions)
        monkeypatch.setattr(learn_graph, "build_chat_model", _build)
        return seen

    return _apply


def _events(resp) -> list[dict[str, Any]]:
    return [json.loads(line) for line in resp.text.splitlines() if line.strip()]


async def test_learn_streams_each_step_and_returns_quoted_facts(async_client, models):
    seen = models(
        {
            "answers": {
                "business_type": {"choice": "beauty", "confidence": 0.9},
                "goal__answer_faq": {"noul": 0.8},
            },
            "usage": {"input_tokens": 100, "output_tokens": 10},
        },
        [
            {
                "f0": "8:00 đến 21:00",
                "f0_quote": "Mở cửa 8:00 đến 21:00",
                "f0_line": "p0",
                "f1": "Ship 30.000đ, miễn phí từ 500.000đ",
                "f1_quote": "ship 30.000đ chị nhé, đơn từ 500.000đ em miễn phí",
                "f1_line": "m1",
            }
        ],
    )
    resp = await async_client.post("/api/decision/learn", json=BODY)

    assert resp.status_code == 200
    events = _events(resp)
    steps = [(e["step"], e["status"]) for e in events if e["type"] == "step"]
    assert steps == [
        ("choose", "running"),
        ("choose", "done"),
        ("extract", "running"),
        ("extract", "done"),
        ("check", "running"),
        ("check", "done"),
        ("escalate", "running"),
        ("escalate", "skipped"),
        ("write", "running"),
        ("write", "done"),
    ]
    usage = [e for e in events if e["type"] == "usage"]
    assert usage[0]["usage"]["model"] == "~typesafe/jev-latest"
    assert usage[0]["usage"]["usage"]["input_tokens"] == 100

    result = events[-1]["result"]
    assert result["answers"]["business_type"]["choice"] == "beauty"
    assert result["facts"]["delivery"]["message_id"] == "m1"
    assert result["facts"]["opening_hours"]["quote"] == "Mở cửa 8:00 đến 21:00"
    assert result["greeting"] == "Dạ em chào chị, chị cần em tư vấn gì ạ? 🌿"
    assert result["escalated"] == []
    # Extract ran on the write model; the Decisions call saw no customer line.
    assert seen["builds"][0]["model_text_name"] == "deepseek/write"
    assert "Ship bao nhiêu" not in seen["decision_payload"]["state"]


async def test_low_confidence_and_failed_quotes_go_to_the_strong_pass(
    async_client, models
):
    seen = models(
        {"answers": {"business_type": {"choice": "beauty", "confidence": 0.3}}},
        [
            # First pass: both quotes are made up or come from a customer.
            {
                "f0": "24/7",
                "f0_quote": "mở cửa 24/7",
                "f0_line": "p0",
                "f1": "miễn phí",
                "f1_quote": "miễn phí luôn",
                "f1_line": "m0",
            },
            # Strong pass.
            {
                "q0": "beauty",
                "q0_confidence": 0.85,
                "f0": "8:00 đến 21:00",
                "f0_quote": "8:00 đến 21:00",
                "f0_line": "p0",
                "f1": "",
                "f1_quote": "",
                "f1_line": "",
            },
        ],
    )
    resp = await async_client.post(
        "/api/decision/learn", json={**BODY, "greeting": None}
    )

    events = _events(resp)
    result = events[-1]["result"]
    assert result["answers"]["business_type"]["confidence"] == 0.85
    assert result["facts"] == {
        "opening_hours": {
            "value": "8:00 đến 21:00",
            "quote": "8:00 đến 21:00",
            "message_id": "p0",
            "escalated": True,
        }
    }
    assert set(result["escalated"]) == {"business_type", "opening_hours", "delivery"}
    assert ("write", "skipped") in [
        (e["step"], e["status"]) for e in events if e["type"] == "step"
    ]
    strong = seen["structured_builds"][1]
    assert strong["model_text_name"] == "deepseek/write"
    assert strong["reasoning_effort"] == "medium"


async def test_a_failed_model_keeps_the_rest(async_client, models, monkeypatch):
    models({"answers": {"business_type": {"choice": "beauty", "confidence": 0.9}}}, [])

    def _broken(**_kwargs):
        raise RuntimeError("provider down")

    monkeypatch.setattr(learn_graph, "build_chat_model", _broken)
    resp = await async_client.post("/api/decision/learn", json=BODY)

    events = _events(resp)
    result = events[-1]["result"]
    assert result["answers"]["business_type"]["choice"] == "beauty"
    assert result["facts"] == {}
    assert result["greeting"] == ""
    statuses = {e["step"]: e["status"] for e in events if e["type"] == "step"}
    # A model that threw reads as failed, not as a step with nothing to do.
    assert statuses["extract"] == "failed"
    assert statuses["write"] == "failed"
    assert statuses["choose"] == "done"


async def test_a_failed_strong_pass_reports_nothing_escalated(
    async_client, models, monkeypatch
):
    models({"answers": {"business_type": {"choice": "beauty", "confidence": 0.3}}}, [])
    calls = {"n": 0}
    real = learn_graph.build_chat_model

    def _second_breaks(**kwargs):
        calls["n"] += 1
        if kwargs.get("reasoning_effort") == "medium":
            raise RuntimeError("provider down")
        return real(**kwargs)

    monkeypatch.setattr(learn_graph, "build_chat_model", _second_breaks)
    resp = await async_client.post(
        "/api/decision/learn", json={**BODY, "fields": {}, "greeting": None}
    )

    events = _events(resp)
    assert events[-1]["result"]["escalated"] == []
    assert ("escalate", "failed") in [
        (e["step"], e["status"]) for e in events if e["type"] == "step"
    ]


async def test_a_rejected_decisions_call_is_reported(async_client, models, monkeypatch):
    models({}, [])
    reported: list[str] = []

    async def _rejected(_payload):
        raise RuntimeError("400 bad model")

    monkeypatch.setattr(learn_graph, "request_decisions", _rejected)
    monkeypatch.setattr(
        learn_graph, "report_model_failure", lambda _exc, model: reported.append(model)
    )
    resp = await async_client.post(
        "/api/decision/learn", json={**BODY, "fields": {}, "greeting": None}
    )

    statuses = {e["step"]: e["status"] for e in _events(resp) if e["type"] == "step"}
    assert statuses["choose"] == "failed"
    assert reported[0] == "~typesafe/jev-latest"


def test_quote_must_come_from_a_shop_or_profile_line():
    req = LearnRequest.model_validate(BODY)
    lines = {m.id: m for m in req.sources[0].messages}
    shop = LearnedFact(value="30k", quote="SHIP   30.000đ chị", message_id="m1")
    customer = LearnedFact(value="free", quote="miễn phí luôn", message_id="m0")
    unknown = LearnedFact(value="x", quote="x", message_id="nope")
    assert quote_holds(shop, lines)
    assert not quote_holds(customer, lines)
    assert not quote_holds(unknown, lines)


def test_sample_keeps_the_roles_asked_and_the_cut():
    req = LearnRequest.model_validate(BODY)
    shop_only = format_sample(req, roles={"shop"})
    assert "[m1] Shop:" in shop_only and "Customer" not in shop_only
    assert len(format_sample(req, limit=80)) <= 80


def test_channels_that_disagree_are_hard():
    req = LearnRequest.model_validate(
        {
            **BODY,
            "questions": {
                **BODY["questions"],
                "business_type__acc-1": BODY["questions"]["business_type"],
                "business_type__acc-2": BODY["questions"]["business_type"],
            },
        }
    )
    questions, fields = hard_items(
        {
            "request": req,
            "answers": {
                "business_type": {"choice": "beauty", "confidence": 0.9},
                "business_type__acc-1": {"choice": "beauty", "confidence": 0.9},
                "business_type__acc-2": {"choice": "restaurant", "confidence": 0.9},
            },
            "failed_facts": ["delivery"],
        }
    )
    assert set(questions) == {
        "business_type",
        "business_type__acc-1",
        "business_type__acc-2",
    }
    # One failed quote alone is not enough to look again.
    assert fields == {}
