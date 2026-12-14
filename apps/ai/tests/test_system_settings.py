"""Admin-saved system settings (ecbot #851) override the AI service's env.

A super admin saves an AI model or timeout in the admin app; it lands in the
`system_settings` table. This service reads that table at most once a minute,
and only while it serves requests, so an idle Neon compute can still sleep.
With no row, or when the table cannot be read, env and code defaults apply.
"""

from __future__ import annotations

from typing import Any

import pytest

from eccho_ai.core import system_settings as module
from eccho_ai.core.system_settings import EDITABLE_SETTINGS, SystemSettings
from eccho_ai.core.variables import AppVars


class _Clock:
    def __init__(self) -> None:
        self.now = 1000.0

    def __call__(self) -> float:
        return self.now


class _Loader:
    def __init__(self, rows: dict[str, Any] | None = None) -> None:
        self.rows: dict[str, Any] = rows or {}
        self.calls = 0
        self.error: Exception | None = None

    async def __call__(self) -> dict[str, Any]:
        self.calls += 1
        if self.error:
            raise self.error
        return dict(self.rows)


@pytest.fixture
def restore_app_vars():
    saved = {key: getattr(AppVars, key) for key in EDITABLE_SETTINGS}
    yield saved
    for key, value in saved.items():
        setattr(AppVars, key, value)


def _settings(loader: _Loader, clock: _Clock) -> SystemSettings:
    return SystemSettings(load=loader, now=clock)


async def test_saved_values_override_env(restore_app_vars) -> None:
    loader = _Loader({"CLASSIFIER_MODEL": "z-ai/glm-5.3-flash", "CLASSIFIER_TIMEOUT_SECONDS": 30})
    await _settings(loader, _Clock()).refresh_if_stale()

    assert AppVars.CLASSIFIER_MODEL == "z-ai/glm-5.3-flash"
    assert AppVars.CLASSIFIER_TIMEOUT_SECONDS == 30.0
    assert AppVars.GUARDRAIL_MODEL == restore_app_vars["GUARDRAIL_MODEL"]


async def test_deleted_row_falls_back_to_env(restore_app_vars) -> None:
    loader, clock = _Loader({"WRITE_MODEL": "a/b"}), _Clock()
    settings = _settings(loader, clock)
    await settings.refresh_if_stale()
    assert AppVars.WRITE_MODEL == "a/b"

    loader.rows = {}
    clock.now += 61
    await settings.refresh_if_stale()

    assert AppVars.WRITE_MODEL == restore_app_vars["WRITE_MODEL"]


async def test_reads_the_table_at_most_once_a_minute(restore_app_vars) -> None:
    loader, clock = _Loader(), _Clock()
    settings = _settings(loader, clock)

    await settings.refresh_if_stale()
    clock.now += 59
    await settings.refresh_if_stale()
    assert loader.calls == 1

    clock.now += 2
    await settings.refresh_if_stale()
    assert loader.calls == 2


async def test_unreadable_table_keeps_serving_and_waits_before_retrying(restore_app_vars) -> None:
    loader, clock = _Loader(), _Clock()
    loader.error = RuntimeError('relation "system_settings" does not exist')
    settings = _settings(loader, clock)

    await settings.refresh_if_stale()  # must not raise
    await settings.refresh_if_stale()

    assert loader.calls == 1
    assert AppVars.CLASSIFIER_MODEL == restore_app_vars["CLASSIFIER_MODEL"]


async def test_ignores_unknown_keys_and_wrongly_typed_values(restore_app_vars) -> None:
    loader = _Loader(
        {
            "OPENROUTER_API_KEY": "sk-should-never-apply",
            "DECISION_MODEL": 42,
            "CHAT_MODEL_TIMEOUT_SECONDS": "fast",
        }
    )
    await _settings(loader, _Clock()).refresh_if_stale()

    assert AppVars.OPENROUTER_API_KEY.get_secret_value() != "sk-should-never-apply"
    assert AppVars.DECISION_MODEL == restore_app_vars["DECISION_MODEL"]
    assert AppVars.CHAT_MODEL_TIMEOUT_SECONDS == restore_app_vars["CHAT_MODEL_TIMEOUT_SECONDS"]


async def test_a_saved_guardrail_model_and_timeout_reach_the_clients(
    restore_app_vars, monkeypatch
) -> None:
    from pydantic import SecretStr

    from eccho_ai.llm.guardrails import content as guardrails
    from eccho_ai.llm.providers.chat_model import build_chat_model

    monkeypatch.setattr(AppVars, "OPENROUTER_API_KEY", SecretStr("sk-test"))
    build_chat_model.cache_clear()
    before = guardrails._get_guardrail_llm()
    loader, clock = _Loader({"GUARDRAIL_MODEL": "z-ai/glm-5.3-flash"}), _Clock()
    settings = _settings(loader, clock)

    await settings.refresh_if_stale()
    after_model = guardrails._get_guardrail_llm()
    loader.rows["CHAT_MODEL_TIMEOUT_SECONDS"] = 45
    clock.now += 61
    await settings.refresh_if_stale()
    after_timeout = guardrails._get_guardrail_llm()

    assert before.model_name == restore_app_vars["GUARDRAIL_MODEL"]
    assert after_model.model_name == "z-ai/glm-5.3-flash"
    assert after_timeout.request_timeout == 45.0
    build_chat_model.cache_clear()


async def test_a_saved_timeout_reaches_the_decisions_client(
    restore_app_vars, monkeypatch
) -> None:
    from pydantic import SecretStr

    from eccho_ai.modules.decision import decisions

    sent: list[float] = []

    class _Response:
        def raise_for_status(self) -> None: ...

        def json(self) -> dict[str, Any]:
            return {}

    class _Client:
        is_closed = False

        async def post(self, *_args: Any, timeout: float, **_kwargs: Any) -> _Response:
            sent.append(timeout)
            return _Response()

    monkeypatch.setattr(decisions, "_client", _Client())
    monkeypatch.setattr(AppVars, "OPENROUTER_API_KEY", SecretStr("sk-test"))
    await _settings(_Loader({"CHAT_MODEL_TIMEOUT_SECONDS": 45}), _Clock()).refresh_if_stale()

    await decisions.request_decisions({"model": "m", "state": "s", "questions": {}})

    assert sent == [45.0]


async def test_a_slow_database_does_not_hold_the_request(
    restore_app_vars, monkeypatch
) -> None:
    import asyncio

    monkeypatch.setattr(module, "_LOAD_TIMEOUT_SECONDS", 0.05)

    async def _hangs() -> dict[str, Any]:
        await asyncio.sleep(10)
        return {"WRITE_MODEL": "a/b"}

    settings = SystemSettings(load=_hangs)
    await asyncio.wait_for(settings.refresh_if_stale(), 1)

    assert AppVars.WRITE_MODEL == restore_app_vars["WRITE_MODEL"]


def test_a_request_applies_saved_settings_once_a_minute(
    client, restore_app_vars, monkeypatch
) -> None:
    loader, clock = _Loader({"WRITE_MODEL": "a/b"}), _Clock()
    from eccho_ai.middlewares import app_middleware

    monkeypatch.setattr(app_middleware, "system_settings", _settings(loader, clock))

    client.get("/health")
    client.get("/health")

    assert AppVars.WRITE_MODEL == "a/b"
    assert loader.calls == 1
