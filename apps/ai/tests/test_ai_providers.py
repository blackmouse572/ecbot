"""AI providers added on the instance (ADR 0028): `<slug>:<model>` routing."""
import pytest
from fastapi import HTTPException
from langchain_anthropic import ChatAnthropic
from langchain_openai import ChatOpenAI
from pydantic import SecretStr

import eccho_ai.core.variables as cv
from eccho_ai.core import ai_providers as registry_module
from eccho_ai.core.ai_providers import AiProviders, split_model
from eccho_ai.llm.providers.chat_model import (
    PROVIDER_FILTERS,
    build_chat_model,
    is_openrouter_model,
    usable_chat_model,
)

ROWS = [
    {"slug": "claude", "kind": "ANTHROPIC", "apiKey": "sk-ant-1"},
    {"slug": "openai", "kind": "OPENAI", "apiKey": "sk-proj-1"},
    {"slug": "google-ai", "kind": "GOOGLE", "apiKey": "AIza-1"},
    {"slug": "cloudflare-ai", "kind": "WORKERS_AI", "apiKey": "cf-1", "accountId": "acc123"},
    {"slug": "aws-bedrock", "kind": "BEDROCK", "apiKey": "br-1", "region": "us-east-1"},
    {"slug": "ollama", "kind": "OPENAI_COMPATIBLE", "baseUrl": "http://10.0.0.5:11434/v1/"},
    {"slug": "openrouter-2", "kind": "OPENROUTER", "apiKey": "sk-or-row"},
]


@pytest.fixture
def providers(monkeypatch):
    """The module registry, filled with ROWS, and no env OpenRouter key."""
    monkeypatch.setattr(cv.AppVars, "OPENROUTER_API_KEY", SecretStr(""))
    registry = registry_module.ai_providers
    saved = registry._by_slug
    registry._apply(ROWS)
    build_chat_model.cache_clear()
    yield registry
    registry._by_slug = saved
    build_chat_model.cache_clear()


def test_split_model_reads_a_slug_but_never_an_openrouter_id():
    assert split_model("claude:claude-haiku-4-5") == ("claude", "claude-haiku-4-5")
    assert split_model("aws-bedrock:anthropic.claude-haiku-4-5-v1:0") == (
        "aws-bedrock",
        "anthropic.claude-haiku-4-5-v1:0",
    )
    assert split_model("deepseek/deepseek-chat:free") == (None, "deepseek/deepseek-chat:free")
    assert split_model("~anthropic/claude-sonnet-latest") == (None, "~anthropic/claude-sonnet-latest")


@pytest.mark.parametrize(
    ("name", "base_url", "key", "model"),
    [
        ("openai:gpt-4.1-mini", "https://api.openai.com/v1", "sk-proj-1", "gpt-4.1-mini"),
        (
            "google-ai:models/gemini-2.5-flash",
            "https://generativelanguage.googleapis.com/v1beta/openai/",
            "AIza-1",
            "gemini-2.5-flash",
        ),
        (
            "cloudflare-ai:@cf/meta/llama-3.3-70b-instruct-fp8-fast",
            "https://api.cloudflare.com/client/v4/accounts/acc123/ai/v1",
            "cf-1",
            "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        ),
        (
            "aws-bedrock:openai.gpt-oss-120b",
            "https://bedrock-mantle.us-east-1.api.aws/v1",
            "br-1",
            "openai.gpt-oss-120b",
        ),
        ("ollama:qwen3-32b", "http://10.0.0.5:11434/v1", "unused", "qwen3-32b"),
    ],
)
def test_openai_compatible_providers_get_their_own_endpoint(providers, name, base_url, key, model):
    llm = build_chat_model(name, temperature=0.2, max_tokens=300, timeout=7.0)
    assert isinstance(llm, ChatOpenAI)
    assert llm.openai_api_base == base_url
    assert llm.openai_api_key.get_secret_value() == key
    assert llm.model_name == model
    assert (llm.temperature, llm.max_tokens, llm.request_timeout) == (0.2, 300, 7.0)
    # OpenRouter's body fields would be refused here.
    assert llm.extra_body is None
    assert not is_openrouter_model(llm)


def test_claude_goes_through_anthropic_with_prompt_caching(providers):
    llm = build_chat_model("claude:claude-haiku-4-5", temperature=0.0, max_tokens=500)
    assert isinstance(llm, ChatAnthropic)
    assert llm.model == "claude-haiku-4-5"
    assert llm.anthropic_api_key.get_secret_value() == "sk-ant-1"
    payload = llm._get_request_payload([("user", "Xin chào")])
    assert payload["cache_control"] == {"type": "ephemeral"}
    assert payload["max_tokens"] == 500
    assert not is_openrouter_model(llm)


def test_an_added_openrouter_keeps_openrouter_routing(providers):
    llm = build_chat_model("openrouter-2:z-ai/glm-5.3-flash", temperature=0.0)
    assert llm.openai_api_key.get_secret_value() == "sk-or-row"
    assert llm.model_name == "z-ai/glm-5.3-flash"
    assert llm.extra_body == {"provider": PROVIDER_FILTERS}
    assert is_openrouter_model(llm)


def test_a_bare_id_uses_an_added_openrouter_when_env_has_no_key(providers):
    llm = build_chat_model("z-ai/glm-5.3-flash", temperature=0.0)
    assert llm.openai_api_key.get_secret_value() == "sk-or-row"


def test_the_env_openrouter_key_wins(providers, monkeypatch):
    monkeypatch.setattr(cv.AppVars, "OPENROUTER_API_KEY", SecretStr("sk-or-env"))
    assert providers.openrouter_key() == "sk-or-env"


def test_an_unknown_provider_is_refused(providers):
    with pytest.raises(HTTPException) as exc_info:
        build_chat_model("removed:some-model")
    assert exc_info.value.status_code == 400
    assert "removed" in exc_info.value.detail


def test_an_agent_on_a_removed_provider_falls_back_to_chat_model(providers, monkeypatch):
    monkeypatch.setattr(cv.AppVars, "CHAT_MODEL", "openai:gpt-5-mini")
    assert usable_chat_model("removed:some-model") == "openai:gpt-5-mini"
    assert usable_chat_model("claude:claude-haiku-4-5") == "claude:claude-haiku-4-5"
    assert usable_chat_model("deepseek/deepseek-v4-flash") == "deepseek/deepseek-v4-flash"


def test_no_chat_model_keeps_the_agent_model(providers, monkeypatch):
    monkeypatch.setattr(cv.AppVars, "CHAT_MODEL", "")
    assert usable_chat_model("removed:some-model") == "removed:some-model"


async def test_refresh_reads_once_a_minute_and_clears_cached_models():
    calls = []
    clock = [0.0]

    async def load():
        calls.append(clock[0])
        return [{"slug": "openai", "kind": "OPENAI", "apiKey": f"sk-{len(calls)}"}]

    registry = AiProviders(load=load, now=lambda: clock[0])
    await registry.refresh_if_stale()
    await registry.refresh_if_stale()
    assert calls == [0.0]
    assert registry.get("openai").api_key == "sk-1"

    clock[0] = 61.0
    await registry.refresh_if_stale()
    assert registry.get("openai").api_key == "sk-2"


async def test_a_failed_read_keeps_the_last_list():
    clock = [0.0]
    rows = [[{"slug": "openai", "kind": "OPENAI", "apiKey": "sk-1"}]]

    async def load():
        if not rows:
            raise RuntimeError("api down")
        return rows.pop()

    registry = AiProviders(load=load, now=lambda: clock[0])
    await registry.refresh_if_stale()
    clock[0] = 61.0
    await registry.refresh_if_stale()
    assert registry.get("openai").api_key == "sk-1"


def test_decisions_use_an_added_openrouter_by_its_slug(providers):
    assert providers.openrouter_route("openrouter-2:~typesafe/jev-latest") == (
        "sk-or-row",
        "~typesafe/jev-latest",
    )
    assert providers.openrouter_route("~typesafe/jev-latest") == ("sk-or-row", "~typesafe/jev-latest")
    assert providers.openrouter_route("openai:gpt-4.1-mini") == ("", "gpt-4.1-mini")


def test_a_changed_openrouter_key_reaches_the_cached_embedding_clients(providers):
    from eccho_ai.llm.retrievers.embeddings import (
        get_chunking_embeddings_client,
        get_embeddings_client,
    )

    get_embeddings_client.cache_clear()
    get_chunking_embeddings_client.cache_clear()
    assert get_embeddings_client().openai_api_key.get_secret_value() == "sk-or-row"

    providers._apply([{"slug": "openrouter-2", "kind": "OPENROUTER", "apiKey": "sk-or-new"}])

    assert get_embeddings_client().openai_api_key.get_secret_value() == "sk-or-new"
    assert get_chunking_embeddings_client().openai_api_key.get_secret_value() == "sk-or-new"


def test_claude_never_gets_a_temperature_above_one(providers):
    llm = build_chat_model("claude:claude-haiku-4-5", temperature=1.6)
    assert llm.temperature == 1.0


def test_the_custom_guardrail_uses_chat_model_for_a_removed_provider(providers, monkeypatch):
    from unittest.mock import MagicMock

    import eccho_ai.llm.guardrails.content as g
    from eccho_ai.models.chat import Chatbots

    monkeypatch.setattr(cv.AppVars, "CHAT_MODEL", "openai:gpt-5-mini")
    bot = MagicMock(spec=Chatbots, model_text_name="removed:some-model", model_temperature=0.7)

    llm = g._build_custom_llm(bot)

    assert llm.model_name == "gpt-5-mini"


async def test_the_job_heartbeat_refreshes_providers_before_each_tick(monkeypatch):
    import asyncio

    from eccho_ai.jobs import main as jobs_main

    order: list[str] = []

    async def refresh():
        if order:  # second tick: stop the endless loop
            raise asyncio.CancelledError
        order.append("refresh")

    class Job:
        async def run(self) -> int:
            order.append("run")
            return 0

    monkeypatch.setattr(jobs_main.ai_providers, "refresh_if_stale", refresh)
    with pytest.raises(asyncio.CancelledError):
        await jobs_main.heartbeat([Job()], interval=0)
    assert order == ["refresh", "run"]
