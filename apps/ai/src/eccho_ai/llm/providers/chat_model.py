"""Stateless LangChain chat-model builder.

A bare model id goes through OpenRouter. `<slug>:<model>` goes to the AI
provider added under that slug (ADR 0028): Claude through Anthropic's own API,
the rest through their OpenAI-compatible endpoints.
"""
from __future__ import annotations

from functools import lru_cache
from typing import TYPE_CHECKING, Any

from fastapi import HTTPException

from eccho_ai.core.ai_providers import AiProvider, ai_providers, split_model
from eccho_ai.core.variables import AppVars

if TYPE_CHECKING:
    from langchain_core.language_models.chat_models import BaseChatModel

# Every call only goes to providers that support every parameter we send
# (tools, structured output, reasoning), run the model at 6 bits or more
# (fp4/int4 copies lose quality; "unknown" keeps Google, Together and
# Fireworks), and do not keep prompts, which hold customer messages and images.
PROVIDER_FILTERS = {
    "require_parameters": True,
    "quantizations": ["fp6", "fp8", "fp16", "bf16", "fp32", "unknown"],
    "data_collection": "deny",
}


@lru_cache(maxsize=32)
def build_chat_model(
    model_text_name: str,
    temperature: float = 1.0,
    max_tokens: int | None = None,
    cache: bool = False,
    reasoning_effort: str | None = None,
    timeout: float | None = None,
    max_retries: int = 2,
) -> BaseChatModel:
    """Build a chat model: OpenRouter for a bare id, else the named provider.

    `model_text_name` is a full OpenRouter id (e.g. "anthropic/claude-sonnet-4.5")
    or `<slug>:<model>` for an added provider (e.g. "claude:claude-haiku-4-5").
    `max_tokens` caps the model's output tokens — without it, the model requests
    its max output capacity (e.g. 65535), which can exceed the OpenRouter
    account's available credit and fail with a 402.

    `cache` attaches a bounded per-instance response cache. Only deterministic
    callers may set it (the guardrail classifier runs at temperature 0.0 with a
    fixed prompt) — never the chatbot's own model. Deliberately NOT LangChain's
    global `set_llm_cache`, which would cache chat responses too.

    Cached by the whole argument tuple (model, temperature, max_tokens, cache,
    reasoning_effort, timeout, max_retries): only identical calls reuse one
    client. Exceptions are never cached by lru_cache.

    `reasoning_effort` ("none", "low", ...) is sent as OpenRouter's
    `reasoning.effort`; left out, the model's own default applies. `timeout`
    bounds one call (CHAT_MODEL_TIMEOUT_SECONDS by default) and `max_retries`
    how often the client tries again after it.
    """
    from langchain_core.caches import InMemoryCache
    from langchain_openai import ChatOpenAI

    if not (0.0 <= temperature <= 2.0):
        raise HTTPException(
            status_code=400,
            detail="Temperature must be between 0.0 and 2.0.",
        )
    maxsize = AppVars.GUARDRAIL_CACHE_MAXSIZE
    response_cache = InMemoryCache(maxsize=maxsize) if cache and maxsize > 0 else None
    call_timeout = AppVars.CHAT_MODEL_TIMEOUT_SECONDS if timeout is None else timeout

    slug, model = split_model(model_text_name)
    if slug is not None:
        provider = ai_providers.get(slug)
        if provider is None:
            raise HTTPException(
                status_code=400,
                detail=f"AI provider '{slug}' is not set up.",
            )
        if provider.kind != "OPENROUTER":
            return _provider_model(
                provider, model, temperature, max_tokens, call_timeout, max_retries, response_cache
            )
        api_key = provider.api_key
    else:
        api_key = ai_providers.openrouter_key()

    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="OPENROUTER_API_KEY is not configured.",
        )
    # OpenRouter prompt caching: Anthropic must be opted in per request via a
    # top-level `cache_control`; Gemini 2.5+ and the rest cache implicitly.
    # The "~" prefix is OpenRouter's auto-router form of a model id.
    is_anthropic = model.lstrip("~").startswith("anthropic/")
    extra_body: dict = {"provider": dict(PROVIDER_FILTERS)}
    if is_anthropic:
        extra_body["cache_control"] = {"type": "ephemeral"}
    if reasoning_effort is not None:
        extra_body["reasoning"] = {"effort": reasoning_effort}

    return ChatOpenAI(
        model=model,
        base_url=AppVars.OPENROUTER_BASE_URL,
        api_key=api_key,
        temperature=temperature,
        max_tokens=max_tokens,
        max_retries=max_retries,
        timeout=call_timeout,
        extra_body=extra_body,
        cache=response_cache,
    )


def _provider_base_url(provider: AiProvider) -> str:
    """The OpenAI-compatible base URL of a provider other than OpenRouter and Claude."""
    if provider.kind == "OPENAI":
        return "https://api.openai.com/v1"
    if provider.kind == "GOOGLE":
        return "https://generativelanguage.googleapis.com/v1beta/openai/"
    if provider.kind == "WORKERS_AI":
        return f"https://api.cloudflare.com/client/v4/accounts/{provider.account_id}/ai/v1"
    if provider.kind == "BEDROCK":
        # The endpoint the API lists the models from, so the ids match.
        return f"https://bedrock-mantle.{provider.region}.api.aws/v1"
    return provider.base_url.rstrip("/")


def _provider_model(
    provider: AiProvider,
    model: str,
    temperature: float,
    max_tokens: int | None,
    timeout: float,
    max_retries: int,
    response_cache: Any,
) -> BaseChatModel:
    """A client for an added provider. OpenRouter's extras (provider filters,
    reasoning effort, session pinning) are left out: these APIs refuse or
    ignore them, so each model keeps its own reasoning default."""
    if provider.kind == "ANTHROPIC":
        from langchain_anthropic import ChatAnthropic

        return ChatAnthropic(
            model=model,
            api_key=provider.api_key,
            # Anthropic takes 0 to 1; the shared settings allow up to 2.
            temperature=min(temperature, 1.0),
            max_tokens=max_tokens,
            max_retries=max_retries,
            timeout=timeout,
            # Top-level automatic prompt caching (direct Anthropic API).
            model_kwargs={"cache_control": {"type": "ephemeral"}},
            cache=response_cache,
        )

    from langchain_openai import ChatOpenAI

    return ChatOpenAI(
        # Google lists its models as "models/<id>"; its chat endpoint wants the id.
        model=model.removeprefix("models/"),
        base_url=_provider_base_url(provider),
        # The OpenAI client refuses an empty key; a keyless local server ignores it.
        api_key=provider.api_key or "unused",
        temperature=temperature,
        max_tokens=max_tokens,
        max_retries=max_retries,
        timeout=timeout,
        cache=response_cache,
    )


def is_openrouter_model(model: Any) -> bool:
    """True for a client built for OpenRouter, which alone takes OpenRouter's
    request extras (provider routing, session id)."""
    base = getattr(model, "openai_api_base", None)
    return base is not None and str(base).rstrip("/") == AppVars.OPENROUTER_BASE_URL.rstrip("/")


def usable_chat_model(model_text_name: str) -> str:
    """The agent's model, or CHAT_MODEL when it names a provider that was removed."""
    slug, _ = split_model(model_text_name)
    if slug is None or ai_providers.get(slug) is not None or not AppVars.CHAT_MODEL:
        return model_text_name
    return AppVars.CHAT_MODEL
