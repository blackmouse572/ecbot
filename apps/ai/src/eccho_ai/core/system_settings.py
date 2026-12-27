"""Admin-saved system settings (AI models and timeouts) layered over env.

A super admin saves these from the admin app (ecbot #851); apps/api writes
them to the `system_settings` table and validates them. This service reads the
table at most once every `_TTL_SECONDS`, and only when a request arrives, so
an idle database can still sleep. A saved value replaces the matching
`AppVars` attribute; a removed row puts the env (or code default) back. When
the table cannot be read, the current values stay and the read is retried
after the same interval. Secrets are never read from here.
"""

from __future__ import annotations

import asyncio
import json
import time
from collections.abc import Awaitable, Callable
from typing import Any

from sqlalchemy import bindparam, text

from eccho_ai.core.app_logger import get_logger
from eccho_ai.core.variables import AppVars
from eccho_ai.llm.providers.chat_model import build_chat_model

logger = get_logger(__name__)

_TTL_SECONDS = 60.0
# A settings read runs on the request path: a slow or waking database must
# not hold the request longer than this.
_LOAD_TIMEOUT_SECONDS = 2.0

# Same keys as ENUM_SYSTEM_SETTING_KEY in apps/api, with the type each holds.
EDITABLE_SETTINGS: dict[str, type] = {
    "CHAT_MODEL": str,
    "CLASSIFIER_MODEL": str,
    "CLASSIFIER_FALLBACK_MODEL": str,
    "GUARDRAIL_MODEL": str,
    "DECISION_MODEL": str,
    "EXTRACT_MODEL": str,
    "WRITE_MODEL": str,
    "VISION_MODEL": str,
    "CHAT_MODEL_TIMEOUT_SECONDS": float,
    "CLASSIFIER_TIMEOUT_SECONDS": float,
}


def _coerce(key: str, value: Any) -> Any | None:
    """The value as its setting's type, or None when it does not fit."""
    if EDITABLE_SETTINGS[key] is str:
        return value.strip() or None if isinstance(value, str) else None
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value)
    return None


class SystemSettings:
    def __init__(
        self,
        load: Callable[[], Awaitable[dict[str, Any]]],
        now: Callable[[], float] = time.monotonic,
    ) -> None:
        self._load = load
        self._now = now
        self._env = {key: getattr(AppVars, key) for key in EDITABLE_SETTINGS}
        self._checked_at: float | None = None
        self._lock = asyncio.Lock()

    def _fresh(self) -> bool:
        return self._checked_at is not None and self._now() - self._checked_at < _TTL_SECONDS

    async def refresh_if_stale(self) -> None:
        if self._fresh():
            return
        async with self._lock:
            if self._fresh():
                return
            self._checked_at = self._now()
            try:
                rows = await asyncio.wait_for(self._load(), _LOAD_TIMEOUT_SECONDS)
            except Exception as exc:  # never fail a request over settings
                logger.warning(
                    "system_settings.load_failed", error=str(exc) or type(exc).__name__
                )
                return
            self._apply(rows)

    def _apply(self, rows: dict[str, Any]) -> None:
        changed: list[str] = []
        for key in EDITABLE_SETTINGS:
            value = self._env[key]
            if key in rows:
                saved = _coerce(key, rows[key])
                if saved is None:
                    logger.warning("system_settings.invalid_value", key=key)
                else:
                    value = saved
            if getattr(AppVars, key) != value:
                setattr(AppVars, key, value)
                changed.append(key)
        if changed:
            # Cached chat models (the guardrail client too) captured the old
            # model or timeout.
            build_chat_model.cache_clear()
            logger.info("system_settings.applied", changed=changed)


async def _load_from_database() -> dict[str, Any]:
    from eccho_ai.core.postgres import PostgresRepo

    stmt = text(
        "select key, value::text as value from system_settings "
        "where deleted = false and key in :keys"
    ).bindparams(bindparam("keys", expanding=True))
    async with PostgresRepo.get_instance().engine.connect() as conn:
        result = await conn.execute(stmt, {"keys": list(EDITABLE_SETTINGS)})
        return {row.key: json.loads(row.value) for row in result}


system_settings = SystemSettings(load=_load_from_database)
