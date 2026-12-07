"""Speed and fallback of POST /api/customer/classify.

The classifier model reasons by default and a provider can hang, so one call
took longer than apps/api waits (Sentry NODE-NESTJS-3). Each call now has its
own short timeout with reasoning off, and a hung or failed call is retried
once on a second model.
"""

from __future__ import annotations

import logging
from typing import Any

import pytest

from eccho_ai.core.variables import AppVars
from eccho_ai.llm.providers.chat_model import build_chat_model
from eccho_ai.modules.customer import routers as customer_router_module
from eccho_ai.modules.customer.models import ClassifyResponse

BODY = {
    "customer_id": "cust-1",
    "conversation_id": "conv-1",
    "recent_messages": [{"role": "user", "text": "hi", "ts": "2026-06-15T12:00:00Z"}],
    "available_tags": [{"name": "VIP", "emoji": None, "description": "Big spender"}],
    "current_tags": [],
}


class _Model:
    def __init__(self, outcome: Any) -> None:
        self._outcome = outcome
        self.calls = 0

    def with_structured_output(self, _schema: type) -> _Model:
        return self

    async def ainvoke(self, _messages: Any) -> Any:
        self.calls += 1
        if isinstance(self._outcome, Exception):
            raise self._outcome
        return self._outcome


@pytest.fixture
def models(monkeypatch):
    """Each model id gets its own fake; records the build arguments."""
    built: dict[str, dict[str, Any]] = {}
    fakes: dict[str, _Model] = {}

    def _apply(primary: Any, fallback: Any) -> tuple[_Model, _Model, dict]:
        fakes[AppVars.CLASSIFIER_MODEL] = _Model(primary)
        fakes[AppVars.CLASSIFIER_FALLBACK_MODEL] = _Model(fallback)

        def _build(*, model_text_name: str, **kwargs: Any) -> _Model:
            built[model_text_name] = kwargs
            return fakes[model_text_name]

        monkeypatch.setattr(customer_router_module, "build_chat_model", _build)
        return (
            fakes[AppVars.CLASSIFIER_MODEL],
            fakes[AppVars.CLASSIFIER_FALLBACK_MODEL],
            built,
        )

    return _apply


async def test_primary_call_has_reasoning_off_a_short_timeout_and_no_retry(
    async_client, models
):
    _primary, fallback, built = models(ClassifyResponse(profile_summary="ok"), None)

    resp = await async_client.post("/api/customer/classify", json=BODY)

    assert resp.status_code == 200
    assert resp.json()["data"]["model"] == AppVars.CLASSIFIER_MODEL
    assert fallback.calls == 0
    args = built[AppVars.CLASSIFIER_MODEL]
    assert args["reasoning_effort"] == AppVars.CLASSIFIER_REASONING_EFFORT == "none"
    assert args["timeout"] == AppVars.CLASSIFIER_TIMEOUT_SECONDS
    assert args["max_retries"] == 0


async def test_a_failed_call_is_retried_once_on_the_fallback_model(
    async_client, models
):
    primary, fallback, built = models(
        TimeoutError("provider hung"), ClassifyResponse(profile_summary="saved")
    )

    resp = await async_client.post("/api/customer/classify", json=BODY)

    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["profile_summary"] == "saved"
    # apps/api meters the tokens against the model that answered.
    assert data["model"] == AppVars.CLASSIFIER_FALLBACK_MODEL
    assert (primary.calls, fallback.calls) == (1, 1)
    args = built[AppVars.CLASSIFIER_FALLBACK_MODEL]
    assert args["reasoning_effort"] == AppVars.CLASSIFIER_FALLBACK_REASONING_EFFORT
    assert args["timeout"] == AppVars.CLASSIFIER_TIMEOUT_SECONDS
    assert args["max_retries"] == 0


async def test_both_models_failing_yields_an_empty_answer(async_client, models):
    models(RuntimeError("down"), RuntimeError("also down"))

    resp = await async_client.post("/api/customer/classify", json=BODY)

    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["tags_to_add"] == []
    assert data["profile_summary"] == ""


def test_the_api_waits_longer_than_both_calls_take():
    # apps/api CUSTOMER_TAG_CLASSIFIER_HTTP_TIMEOUT_MS is 90 s.
    assert 2 * AppVars.CLASSIFIER_TIMEOUT_SECONDS < 90 - 15


async def test_the_tags_the_model_picks_are_logged(async_client, models, caplog):
    models(ClassifyResponse(tags_to_add=["VIP", "Invented"]), None)

    with caplog.at_level(logging.INFO, logger="uvicorn.info"):
        await async_client.post("/api/customer/classify", json=BODY)

    line = next(r.getMessage() for r in caplog.records if "customer.classify done" in r.getMessage())
    assert "conv-1" in line
    assert "'VIP'" in line and "'Invented'" in line


def test_build_chat_model_sends_reasoning_effort_timeout_and_retries(monkeypatch):
    monkeypatch.setattr(
        AppVars, "OPENROUTER_API_KEY", type(AppVars.OPENROUTER_API_KEY)("k")
    )
    build_chat_model.cache_clear()

    llm = build_chat_model(
        model_text_name="x/model",
        reasoning_effort="none",
        timeout=20.0,
        max_retries=0,
    )

    assert llm.extra_body["reasoning"] == {"effort": "none"}
    assert llm.request_timeout == 20.0
    assert llm.max_retries == 0


def test_build_chat_model_defaults_are_unchanged(monkeypatch):
    monkeypatch.setattr(
        AppVars, "OPENROUTER_API_KEY", type(AppVars.OPENROUTER_API_KEY)("k")
    )
    build_chat_model.cache_clear()

    llm = build_chat_model(model_text_name="x/model")

    assert "reasoning" not in llm.extra_body
    assert llm.request_timeout == AppVars.CHAT_MODEL_TIMEOUT_SECONDS
    assert llm.max_retries == 2
