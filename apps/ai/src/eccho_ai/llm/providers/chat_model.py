"""Stateless LangChain chat-model builder, routed through OpenRouter.

Replaces the old `AIFactory.get_langchain_llm` static method: building a chat
model needs no instance state, so it is a plain (cached) function.
"""
from __future__ import annotations

from functools import lru_cache
from typing import TYPE_CHECKING

from fastapi import HTTPException

from eccho_ai.core.variables import AppVars

if TYPE_CHECKING:
    from langchain_openai import ChatOpenAI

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
) -> "ChatOpenAI":
    """Build a chat model routed through the OpenRouter gateway.

    `model_text_name` is a full OpenRouter id (e.g. "anthropic/claude-sonnet-4.5").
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

    api_key = AppVars.OPENROUTER_API_KEY.get_secret_value()
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail="OPENROUTER_API_KEY is not configured.",
        )
    if not (0.0 <= temperature <= 2.0):
        raise HTTPException(
            status_code=400,
            detail="Temperature must be between 0.0 and 2.0.",
        )
    # OpenRouter prompt caching: Anthropic must be opted in per request via a
    # top-level `cache_control`; Gemini 2.5+ and the rest cache implicitly.
    # The "~" prefix is OpenRouter's auto-router form of a model id.
    is_anthropic = model_text_name.lstrip("~").startswith("anthropic/")
    extra_body: dict = {"provider": dict(PROVIDER_FILTERS)}
    if is_anthropic:
        extra_body["cache_control"] = {"type": "ephemeral"}
    if reasoning_effort is not None:
        extra_body["reasoning"] = {"effort": reasoning_effort}

    maxsize = AppVars.GUARDRAIL_CACHE_MAXSIZE
    response_cache = InMemoryCache(maxsize=maxsize) if cache and maxsize > 0 else None

    return ChatOpenAI(
        model=model_text_name,
        base_url=AppVars.OPENROUTER_BASE_URL,
        api_key=api_key,
        temperature=temperature,
        max_tokens=max_tokens,
        max_retries=max_retries,
        timeout=AppVars.CHAT_MODEL_TIMEOUT_SECONDS if timeout is None else timeout,
        extra_body=extra_body,
        cache=response_cache,
    )
