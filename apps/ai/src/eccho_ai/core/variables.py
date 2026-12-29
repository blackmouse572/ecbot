import os
import re
from pathlib import Path
from typing import Literal
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from pydantic import Field, SecretStr, ValidationInfo, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


# App root = the dir containing `src/` (…/apps/ai). This file lives at
# src/eccho_ai/configs/variables.py, so walk up 4 levels. `.env` is optional —
# in containers/CI env vars are injected directly.
_APP_ROOT = Path(__file__).resolve().parents[3]


class _AppVars(BaseSettings):
    """
    Application variables loaded from environment variables or .env file
    """
    model_config = SettingsConfigDict(
        env_file=_APP_ROOT / ".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    # Generals
    ENV: Literal["development", "staging", "production"] = "development"
    LOG_LEVEL: str = "INFO"
    # Sentry error tracking (#87); empty disables it.
    SENTRY_DSN: str = ""
    MAX_CONCURRENT_REQUESTS: int = 100

    # Set only by the enterprise image; unset uses the bundled AGENT.md.
    AGENT_PROMPT_PATH: Path | None = Field(default=None)

    # LLMs - optional, depends on provider
    ANTHROPIC_API_KEY: SecretStr = Field(default=SecretStr(""))
    OPENAI_API_KEY: SecretStr = Field(default=SecretStr(""))
    DEEPSEEK_API_KEY: SecretStr = Field(default=SecretStr(""))
    FIRECRAWL_API_KEY: SecretStr = Field(default=SecretStr(""))
    OPENROUTER_API_KEY: SecretStr = Field(default=SecretStr(""))
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    # The native Decisions API is not under the chat gateway's /v1 path, so it
    # has its own setting. A proxy/gateway overrides both URLs explicitly.
    OPENROUTER_DECISIONS_URL: str = "https://openrouter.ai/api/alpha/decisions"
    # Which OpenRouter provider serves replies: "price", "throughput" or
    # "latency". Empty keeps OpenRouter's own routing. A request's
    # `provider_sort` wins over it.
    OPENROUTER_PROVIDER_SORT: str = ""
    # Bounds a single chat-model call (the chatbot's own model, via build_chat_model)
    # so a hung upstream can't hang the agent loop indefinitely.
    CHAT_MODEL_TIMEOUT_SECONDS: float = 60.0

    # Postgres - required
    POSTGRES_URL: SecretStr
    RAG_POSTGRES_URL: SecretStr | None = Field(default=None)

    # Tool registry callback (apps/api). Required only when executing workspace tools.
    AI_SERVICE_API_KEY: SecretStr = Field(default=SecretStr(""))
    AI_SERVICE_API_SECRET: SecretStr = Field(default=SecretStr(""))
    API_BASE_URL: str = Field(default="http://localhost:3000")

    # Shared secret checked on every inbound apps/api -> apps/ai call
    # (`X-Internal-Token`, see `core/security.py`). Must match apps/api's own
    # API_INTERNAL_TOKEN. Empty means the service fails closed (503).
    API_INTERNAL_TOKEN: SecretStr = Field(default=SecretStr(""))

    # Langsmith tracing - optional
    LANGSMITH_TRACING: bool = Field(default=False)
    LANGSMITH_ENDPOINT: str = "https://api.smith.langchain.com"
    LANGSMITH_API_KEY: SecretStr = Field(default=SecretStr(""))
    LANGSMITH_PROJECT: str = "eccho"

    # Embedding (chunking job) - full OpenRouter model id, same gateway as the chat models
    EMBEDDING_MODEL: str = "google/gemini-embedding-001"
    EMBEDDING_DIMENSIONS: int = 768
    EMBEDDING_BATCH_SIZE: int = 20
    EMBEDDING_TIMEOUT_SECONDS: float = 30.0

    # Chunking pipeline
    CHUNK_SIZE: int = 512
    CHUNK_OVERLAP: int = 50
    CRAWL_MAX_DEPTH: int = 3
    CRAWL_MAX_PAGES: int = 50
    CRAWL_SAME_DOMAIN_ONLY: bool = True

    # MinIO / S3 (used by the jobs service to download FILE attachments)
    MINIO_ENDPOINT: str = "localhost:9000"
    MINIO_ACCESS_KEY: SecretStr = Field(default=SecretStr(""))
    MINIO_SECRET_KEY: SecretStr = Field(default=SecretStr(""))
    MINIO_SECURE: bool = False

    # RAG ingest/retrieval
    RAG_LOCAL_STORAGE_DIR: str = "storage/rag_uploads"
    RAG_CHUNK_SIZE: int = 1000
    RAG_CHUNK_OVERLAP: int = 150
    RAG_EMBEDDING_MODEL: str = "google/gemini-embedding-001"
    RAG_EMBEDDING_DIMENSION: int = 768
    RAG_RETRIEVAL_ENABLED: bool = True
    RAG_RETRIEVAL_TOP_K: int = 5
    RAG_RETRIEVAL_CANDIDATE_LIMIT: int = 24
    RAG_RETRIEVAL_CONTEXT_MAX_CHARS: int = 6000
    RAG_RETRIEVAL_MIN_SCORE: float = 0.05
    # A chatbot whose whole knowledge is at most this many characters gets all
    # of it every turn instead of a search (0 turns this off). About the size
    # of a full search result (RAG_RETRIEVAL_CONTEXT_MAX_CHARS), so no turn costs more.
    RAG_FULL_KNOWLEDGE_MAX_CHARS: int = 6000
    # Media items listed to the agent per turn (send_media), nearest first.
    RAG_MEDIA_LIMIT: int = 8
    # When False, skip the cross-encoder reranker (no sentence-transformers/torch
    # load) and rank by the hybrid similarity/FTS score. Set False on small instances.
    RAG_RERANK_ENABLED: bool = True
    RAG_RERANK_CROSS_ENCODER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"
    RAG_RERANK_BATCH_SIZE: int = 16
    # The cross-encoder scores only this many of the merged candidates, the
    # best by similarity/keyword score: on one vCPU 48 of ~850 characters took
    # 5 s, 16 take 1.8 s (2026-12-29).
    RAG_RERANK_MAX_CANDIDATES: int = 16
    # Torch threads for the cross-encoder. Torch sizes its pool to the cores
    # it sees, not to Cloud Run's 1 vCPU; raise it on a bigger machine.
    RAG_RERANK_THREADS: int = 1

    @property
    def API_TOOL_EXECUTION_COMMAND_URL(self) -> str:
        '''Construct the full URL for the API tool execution command'''
        return f"{self.API_BASE_URL}/api/v1/system/internal/tool/execute"

    # Reply model for an agent whose model names an AI provider that was
    # removed (admin "Trả lời khách (Mặc định)"). Empty: no stand-in.
    CHAT_MODEL: str = ""
    # Replies think first by default: DeepSeek V4.1 Flash at "high" spent 368
    # of its 491 output tokens per call thinking (prod, 2026-12-29), in a
    # reply of 2 to 5 calls. A model that cannot stop thinking (GLM, MiniMax,
    # Claude 5.5) refuses "none" and replies with its own default.
    CHAT_REASONING_EFFORT: str = "none"
    # Auxiliary OpenRouter chat models (guardrail model-tier + customer classifier/summary).
    GUARDRAIL_MODEL: str = "~deepseek/deepseek-flash-latest"
    CLASSIFIER_MODEL: str = "~deepseek/deepseek-flash-latest"
    CUSTOMER_CLASSIFIER_TEMPERATURE: float = 0.1
    # The customer classifier reasons by default and once took longer than
    # apps/api waits (30 s then). Off, it answers in 2-4 s with the same tags
    # (eval 2026-12-06). Each call has its own short timeout and no retry; a
    # hung or failed call goes once to the fallback model. apps/api waits 90 s.
    CLASSIFIER_REASONING_EFFORT: str = "none"
    CLASSIFIER_TIMEOUT_SECONDS: float = 20.0
    CLASSIFIER_FALLBACK_MODEL: str = "minimax/minimax-m3.1-flash"
    # MiniMax cannot turn reasoning off.
    CLASSIFIER_FALLBACK_REASONING_EFFORT: str = "low"
    # OpenRouter model that answers agent-builder decisions (System One-shaped).
    # It must be a decisions model (Jev, Gemini Decision, Liquid, ...): all of
    # them use OpenRouter's native /alpha/decisions endpoint.
    DECISION_MODEL: str = "~typesafe/jev-latest"
    # Chat model that copies stated details out of a description
    # (/decision/extract): decisions models cannot write text.
    EXTRACT_MODEL: str = "z-ai/glm-5.3-flash"
    # OpenRouter model that drafts short shop messages (/decision/write, #506).
    WRITE_MODEL: str = "~deepseek/deepseek-v4-flash-latest"
    # Off: the model thinks by default, and its thinking used up the token cap
    # before a week of post suggestions was written.
    WRITE_REASONING_EFFORT: str = "none"
    # Describes inbound customer images (must accept image input).
    VISION_MODEL: str = "z-ai/glm-5.3-flash"
    # Images one burst can have described (a Telegram album or Messenger
    # multi-select holds up to 10).
    VISION_MAX_IMAGES: int = 10
    # Catalog images from the operator instructions shown alongside, so the
    # description can name the product a customer photo shows.
    VISION_MAX_CATALOG_IMAGES: int = 6
    # KEEP IN SYNC with apps/api MESSAGE_MEDIA_MAX_BYTES (what it stores).
    VISION_MAX_IMAGE_BYTES: int = 5 * 1024 * 1024
    # OpenRouter image-generation model.
    IMAGE_MODEL: str = "google/gemini-2.5-flash-image"

    # ── Caching (#318) ────────────────────────────────────────────────────────
    # Guardrail tier-2 runs at temperature 0.0 with a fixed system prompt, so its
    # verdicts are deterministic and safe to memoize. Scoped to that one client —
    # the chatbot's own model is never cached. 0 disables.
    GUARDRAIL_CACHE_MAXSIZE: int = 1000
    # Repeated RAG queries re-embed the same normalized text otherwise.
    EMBEDDING_CACHE_MAXSIZE: int = 512
    EMBEDDING_CACHE_TTL_SECONDS: float = 300.0
    # Backstop only — apps/api invalidates explicitly on chatbot/tool/skill edits.
    # 0 disables the cache (every request re-queries).
    CHATBOT_CACHE_TTL_SECONDS: float = 60.0

    @field_validator("POSTGRES_URL", "RAG_POSTGRES_URL", mode="after")
    @classmethod
    def ensure_asyncpg_driver(
        cls,
        v: SecretStr | None,
        info: ValidationInfo,
    ) -> SecretStr | None:
        '''Ensure that Postgres URLs use asyncpg and are compatible with SQLAlchemy.'''
        if v is None:
            return v
        url_str = v.get_secret_value()
        if not url_str.strip():
            if info.field_name == "RAG_POSTGRES_URL":
                return None
            raise ValueError(f"{info.field_name} cannot be empty")

        url_str = re.sub(r"^postgres(?:ql)?(?:\+[a-zA-Z0-9_]+)?://", "postgresql+asyncpg://", url_str)

        parsed = urlparse(url_str)
        params = parse_qs(parsed.query, keep_blank_values=True)
        params.pop("channel_binding", None)
        if "sslmode" in params:
            params["ssl"] = params.pop("sslmode")
        clean_query = urlencode({k: v[0] for k, v in params.items()})
        clean_url = urlunparse(parsed._replace(query=clean_query))

        return SecretStr(clean_url)

    @property
    def is_production(self) -> bool:
        '''Convenience property to check if the app is running in production environment'''
        return self.ENV == "production"

    def debug_app_vars(self):
        '''Print all application variables for debugging purposes, hiding sensitive information'''
        print("=" * 50)
        for field_name, field_value in self.model_dump().items():
            if isinstance(field_value, SecretStr):
                print(f"{field_name}: {'*' * 8} (hidden)")
            else:
                print(f"{field_name}: {field_value}")
        print("=" * 50)

    def __init__(self, **values):
        super().__init__(**values)
        # Sync with os environment
        for key, value in self.model_dump().items():
            if key not in os.environ:
                # Handle secret values
                if isinstance(value, SecretStr):
                    os.environ[key] = value.get_secret_value()
                # Handle boolean values
                elif isinstance(value, bool):
                    os.environ[key] = str(value).lower()
                # Handle other types (int, str, etc.)
                elif value is not None:
                    os.environ[key] = str(value)


AppVars = _AppVars()

if AppVars.ENV == "development":
    AppVars.debug_app_vars()
