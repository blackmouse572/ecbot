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


async def test_a_change_rebuilds_cached_chat_models(restore_app_vars, monkeypatch) -> None:
    cleared: list[bool] = []
    monkeypatch.setattr(module.build_chat_model, "cache_clear", lambda: cleared.append(True))
    loader, clock = _Loader({"CHAT_MODEL_TIMEOUT_SECONDS": 45}), _Clock()
    settings = _settings(loader, clock)

    await settings.refresh_if_stale()
    clock.now += 61
    await settings.refresh_if_stale()  # same values: nothing to rebuild

    assert cleared == [True]


def test_each_request_checks_for_saved_settings(client, monkeypatch) -> None:
    calls: list[bool] = []

    async def _refresh() -> None:
        calls.append(True)

    monkeypatch.setattr(module.system_settings, "refresh_if_stale", _refresh)
    client.get("/health")

    assert calls == [True]
