"""AI providers added on the instance (apps/api `ai_providers`, ADR 0028).

A model setting or an agent model can name one as `<slug>:<model>`. Only the
API holds SECRET_KEY, so the opened keys come from its system route, read at
most once a minute like `system_settings`. A bare model id still means
OpenRouter: the env OPENROUTER_API_KEY first, else an added OpenRouter.
"""
from __future__ import annotations

import asyncio
import re
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from eccho_ai.core.app_logger import get_logger
from eccho_ai.core.variables import AppVars

logger = get_logger(__name__)

_TTL_SECONDS = 60.0
_LOAD_TIMEOUT_SECONDS = 2.0

# Same as SYSTEM_SETTING_PROVIDER_MODEL_PATTERN in apps/api. An OpenRouter id
# never matches: its first part holds a "/" ("deepseek/deepseek-chat:free").
PROVIDER_MODEL = re.compile(r"^([a-z0-9][a-z0-9-]*):(\S+)$")


@dataclass(frozen=True)
class AiProvider:
    slug: str
    kind: str
    api_key: str = ""
    base_url: str = ""
    account_id: str = ""
    region: str = ""


def split_model(name: str) -> tuple[str | None, str]:
    """(`slug`, model) for `<slug>:<model>`, else (None, name)."""
    match = PROVIDER_MODEL.match(name) if isinstance(name, str) else None
    return (match.group(1), match.group(2)) if match else (None, name)


class AiProviders:
    def __init__(
        self,
        load: Callable[[], Awaitable[list[dict[str, Any]]]],
        now: Callable[[], float] = time.monotonic,
    ) -> None:
        self._load = load
        self._now = now
        self._by_slug: dict[str, AiProvider] = {}
        self._checked_at: float | None = None
        self._lock = asyncio.Lock()

    def get(self, slug: str) -> AiProvider | None:
        return self._by_slug.get(slug)

    def openrouter_key(self) -> str:
        """The key bare model ids use: env first, else the first added OpenRouter."""
        env = AppVars.OPENROUTER_API_KEY.get_secret_value()
        if env:
            return env
        for provider in self._by_slug.values():
            if provider.kind == "OPENROUTER" and provider.api_key:
                return provider.api_key
        return ""

    def openrouter_route(self, name: str) -> tuple[str, str]:
        """(key, model id) for an OpenRouter-only call (Decisions API): a bare id
        uses `openrouter_key`, `<slug>:<id>` that added OpenRouter's key. Any
        other provider gives no key."""
        slug, model = split_model(name)
        if slug is None:
            return self.openrouter_key(), model
        provider = self.get(slug)
        if provider is None or provider.kind != "OPENROUTER":
            return "", model
        return provider.api_key, model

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
            except Exception as exc:  # never fail a request over providers; keep the last list
                logger.warning("ai_providers.load_failed", error=str(exc) or type(exc).__name__)
                return
            self._apply(rows)

    def _apply(self, rows: list[dict[str, Any]]) -> None:
        by_slug = {
            row["slug"]: AiProvider(
                slug=row["slug"],
                kind=row["kind"],
                api_key=row.get("apiKey") or "",
                base_url=row.get("baseUrl") or "",
                account_id=row.get("accountId") or "",
                region=row.get("region") or "",
            )
            for row in rows
            if row.get("slug") and row.get("kind")
        }
        if by_slug == self._by_slug:
            return
        self._by_slug = by_slug
        # Cached clients hold the old key or base URL.
        from eccho_ai.llm.providers.chat_model import build_chat_model
        from eccho_ai.llm.retrievers.embeddings import (
            get_chunking_embeddings_client,
            get_embeddings_client,
        )

        build_chat_model.cache_clear()
        get_embeddings_client.cache_clear()
        get_chunking_embeddings_client.cache_clear()
        logger.info("ai_providers.applied", slugs=sorted(by_slug))


async def _load_from_api() -> list[dict[str, Any]]:
    if not AppVars.AI_SERVICE_API_KEY.get_secret_value():
        return []  # no system key (local tests): only the env OpenRouter key
    from eccho_ai.core.api_client import ApiClient

    result = await ApiClient.get_instance().get("/system/internal/ai-providers")
    rows = result.get("data") if isinstance(result, dict) else result
    return rows if isinstance(rows, list) else []


ai_providers = AiProviders(load=_load_from_api)
