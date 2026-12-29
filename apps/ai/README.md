# AI Agent Instructions & Repository Context

**CRITICAL INSTRUCTION FOR AI AGENTS:** Read this entire document before implementing features, fixing bugs, or investigating issues. It contains the essential context, structure, and conventions for this repository.

## Quick start

Run from the repo root unless a step says otherwise.

1. **Env.** `pnpm setup:local` creates `apps/ai/.env` from `.env.example` and fills the generated values. Add `OPENROUTER_API_KEY` yourself, or skip it and add an AI provider in the app. `POSTGRES_URL` already points at the Postgres from step 2. The `RAG_*` variables have working defaults, and `RAG_POSTGRES_URL` falls back to `POSTGRES_URL` when empty. `FIRECRAWL_API_KEY` is only needed to ingest a URL.
2. **Database.** `docker compose up -d` starts Postgres with pgvector. A hosted database needs `CREATE EXTENSION vector` first. Then apply the schema with `pnpm --filter api migration:up`.
3. **Run.** `pnpm --filter ai dev`, then `curl localhost:8000/health`. For step 5 also start the API and the app in a second terminal with `pnpm dev:app` (API on :8080, app on :5173). The root README quick start covers the shared setup.
4. **Test.** From `apps/ai/`, `uv run pytest -m "not integration"`. Integration tests need a live Postgres with the `vector` extension.
5. **Check RAG end to end.** In the app, upload a document to the knowledge base, link it to an agent, then ask a question in Test chat. The answer should use the document's content and carry no `[KB-n]` labels, source ids or file names. Sources come back in the message metadata.

## 1. Step-by-Step Implementation Workflow

Whenever you are given a task, execute it using the following sequence:

1. **Scan Structure:** Understand where the change belongs.
2. **Check Models/Schemas:** Review existing models in `models/` or `modules/<name>/models/` before creating new ones.
3. **Brainstorm & Propose:** Briefly outline your approach before writing extensive code.
4. **Implement Code:** Write clean, modular code adhering to the conventions below.
5. **Run Tests:** Write and execute tests (`uv run pytest -m "not integration"`). Prefer end-to-end testing.
6. **Run Deploy Test:** Verify build integrity via Docker (`docker build ...` and `docker run ...`).
7. **Update Docs:** Update this file with new folder structures or APIs.
8. **Commit Code:** Use `git add apps/ai && git commit -m "<implement summary>"`.

## 2. App Conventions & Rules of Engagement

**General Coding Rules:**

- Focus on the 80/20 rule: deliver high-impact, functional code without unnecessary over-engineering.
- Do not hallucinate imports. Only use standard libraries or dependencies explicitly listed in `pyproject.toml`.
- Logging: always use the custom structured logger.
  - Usage: `from eccho_ai.core.app_logger import get_logger`, then `logger = get_logger(__name__)`.
- Use Python type hints for function arguments and return types.

**Schema & Model Definition:**

- `TypedDict`: use for simple dictionary types.
- `Pydantic`: use for application API schema requests, responses, or anything requiring strong validation.
- `SQLModel`: use exclusively for database schemas/entities.
  - Location: define in `src/eccho_ai/models/`.
  - Constraint: this application only reads from the core application database; these models should not create/update the actual DB schema.
  - JSON fields: use `JSON` for lists/dicts.
  - Datetimes: use `sa_type=DateTime(timezone=True)`.
  - IDs: use `UUID` for ID-related fields.
  - Performance: prefer one-round trips for fetching data. Use `joinedload` and SQLModel relationships.
- If a model is synced from `apps/api` or another source, add a comment referencing its origin.

**Prebuilt providers & infra:**

- `build_chat_model` (`llm/providers/chat_model.py`): build a LangChain chat model from config — stateless, cached. A bare model id goes through OpenRouter; `<slug>:<model>` goes to an AI provider added on the instance (ADR 0028): Claude through `langchain-anthropic`, OpenAI, Google AI, Workers AI, Bedrock and OpenAI-compatible servers through their OpenAI-compatible endpoints. The providers and their opened keys come from apps/api `GET /system/internal/ai-providers`, read at most once a minute (`core/ai_providers.py`).
- `get_google_provider()` (`llm/providers/google.py`): cached image-generation client (OpenRouter `/images`).
- `get_embeddings_client()` (`llm/retrievers/embeddings.py`): cached embeddings client (OpenRouter `/embeddings`), shared by RAG ingest/retrieval and the chunking job.
- `PostgresRepo` (`core/postgres.py`): common DB access with generic typing.

## 3. Folder Structure & Important Files

Root is inside `apps/ai/`.

`src/` layout, single package `eccho_ai`, managed by **uv** (editable install).

```text
apps/ai/
+-- .env.example              # Env variables. Keep synced with core/variables.py
+-- Dockerfile                # uv-based; entry = eccho_ai.main:app
+-- pyproject.toml            # deps + [project.scripts] eccho-ai + pytest config
+-- uv.lock
+-- src/eccho_ai/
|   +-- main.py               # FastAPI app factory + `run()` console entry
|   +-- core/                 # cross-cutting infra
|   |   +-- variables.py      # App variables (pydantic-settings)
|   |   +-- app_logger.py     # Structlog definition
|   |   +-- sentry.py         # init_sentry(): Sentry, only when SENTRY_DSN is set
|   |   +-- app_configs.py    # Swagger config
|   |   +-- postgres.py       # PostgresRepo (generic DB access)
|   |   +-- system_settings.py # Admin-saved AI models/timeouts over AppVars (60 s refresh per request)
|   |   +-- api_client.py     # apps/api HTTP client
|   +-- llm/                  # shared LangChain layer
|   |   +-- providers/        # chat_model (build_chat_model) + google (images)
|   |   +-- agents/           # shared agent + ChatbotConfigMiddleware (per-request config; one run per identical tool call), SteeringMiddleware (newer customer messages join a running turn)
|   |   +-- tools/            # operator_tools, system_tools, skills (load_skill)
|   |   +-- prompts/          # AGENT.md (package data) + loader (render_system_prompt) + current_time (per-turn clock) + opening_hours (per-turn open/closed)
|   |   +-- retrievers/       # rag retrieval, pgvector store, text processing, pdf/web readers
|   |   +-- guardrails/       # content (input/output policy) + secrets (scan)
|   +-- modules/              # feature routers + orchestration
|   |   +-- chat/             # chat/stream endpoints, services, customer context
|   |   +-- customer/         # customer classification/context endpoints
|   |   +-- rag/              # RAG ingest endpoints + orchestration
|   +-- jobs/                 # in-process ingest/chunking heartbeat
|   +-- models/               # SQLModel schemas + app response models
|   +-- middlewares/  utils/
+-- tests/                    # pytest (imports eccho_ai.*)
+-- eval/                     # datasets / cases / runners (scaffold — see eval/README.md)
+-- storage/                  # runtime RAG uploads (gitignored)
```

## 4. Common Scripts

Run these commands from `apps/ai/` unless otherwise specified:

- Install/sync deps: `uv sync`
- Run dev server: `uv run uvicorn eccho_ai.main:app --reload` (or `pnpm dev`)
- Run unit tests: `uv run pytest -m "not integration"` (integration needs a live Postgres)
- Build Docker image: `docker build -t eccho-ai .`
- Run Docker container: `docker run -d --rm --name eccho-ai-c -p 8000:8000 --env-file .env eccho-ai`
- Verify: `docker logs eccho-ai-c` or `curl localhost:8000/health`

## 5. Current APIs

- `GET /health` - Health check endpoint.
- `POST /api/chat/message` - Synchronous chat endpoint.
- `POST /api/chat/stream` - SSE chat endpoint.
- `DELETE /api/chat/chatbot-cache/{chatbot_id}` - Drop this chatbot's cached config. Called by `apps/api` when the chatbot's config, tools or skills change.
- Customer endpoints are registered from `modules/customer/routers.py`.

The AI chat service is stateless for durable conversation storage. `apps/api` is the source of truth for conversation history and injects prior turns through `ChatRequest.history`. The AI service injects per-turn RAG context into the current prompt only.

### Chat Stream Events

Streaming responses from `/api/chat/stream` use the **Vercel AI SDK v5 UI Message Stream protocol** (typed parts).

Response header: `x-vercel-ai-ui-message-stream: v1`

Supported part types (streamed as `data: <serialized-part>\n\n`):

- **Flow control:** `start`, `start-step`, `finish-step`, `finish`
- **Text deltas:** `text-start`, `text-delta`, `text-end`
- **Reasoning (model reasoning/CoT):** `reasoning-start`, `reasoning-delta`, `reasoning-end`
- **Tool calls:** `tool-input-available` (tool name + args), `tool-output-available` (tool result)
- **Metadata:** `source-url` (RAG citations), `message-metadata` (token usage, latency)
- **Tool kind (custom):** `data-tool-meta`, sent right after `tool-input-available` with `id` = the tool call id and `data` = `{kind, label?}`. `kind` is `http` or `mcp` (registry tools, from the tool's `metadata`), `skill` (`load_skill`), or `customer` / `tag` / `followup` / `image` for built-ins (by name), else `tool`. See `TOOL_META_KEY` in `modules/chat/constants.py`.
- **Knowledge search (custom):** `data-knowledge` `{count}`, sent after `start` when retrieval found sources. RAG runs before the agent, so it is not a tool call; file names stay out of it because the widget shows parts to customers.
- **Guardrails (custom):** `data-guardrail` (content policy filter results). Reason `prompt_leak`: the reply began reproducing the system prompt (`modules/chat/prompt_leak.py`), so the stream is cut at the first marker and apps/api sends the fallback message.
- **Errors & termination:** `error` (stream-side failure), `data: [DONE]` (final terminator)

### Agent prompt

The per-agent part of the prompt is compiled in `apps/api` from the agent builder's profile (`@repo/agent-blueprint`) and arrives as the chatbot's `generalKnowledge`; this service adds the always-on security and quality core from `AGENT.md`. See [ADR-0017](../../docs/adr/0017-agent-profile-compiled-prompt.md).

### RAG / Knowledge Base Ingest

Configured with the `/api/rag` prefix.

- `POST /api/rag/ingest/upload`
  - Uploads a `pdf`, `docx`, or `txt` document, normalizes text, chunks it, embeds chunks, and stores vectors in PostgreSQL pgvector.
  - Payload: multipart form data with `file`, optional `chunk_size`, optional `chunk_overlap`, optional `knowledge_base_id`, optional `chatbot_id`.

- `POST /api/rag/ingest/url`
  - Scrapes a website URL through Firecrawl, extracts markdown content, normalizes text, chunks it, embeds chunks, and stores vectors in PostgreSQL pgvector.
  - Payload: JSON with `url`, optional `chunk_size`, optional `chunk_overlap`, optional `knowledge_base_id`, optional `chatbot_id`, optional `only_main_content`, optional `max_age`, and optional `parsers`.

- `GET /api/rag/documents`
  - Lists recently ingested RAG documents and processing status.

- `GET /api/rag/chatbots`
  - Lists chatbot IDs and model settings for local RAG testing.

- `POST /api/rag/retrieve`
  - Debug endpoint for retrieving knowledge-base context before the chat agent answers.
  - Response includes formatted context, chunks, rerank scores, and `sources`.

Chat requests automatically run RAG retrieval for completed documents attached to the chatbot through `rag_documents.metadata.chatbot_id`. Retrieval uses PostgreSQL full-text search and pgvector cosine similarity, then reranks candidates with a cross-encoder model before injecting context into the user prompt. When everything a chatbot knows fits `RAG_FULL_KNOWLEDGE_MAX_CHARS` (6000 characters by default, 0 turns it off), every turn gets all of it instead of a search (retrieval status `full`), so slang and follow-ups cannot miss. Otherwise, the agent also gets the `search_knowledge` tool (`llm/tools/knowledge_tool.py`): if the context it was given does not answer the customer, it searches again with its own query in the shop's words (at most twice per turn) before saying it does not know, and what it finds is added to the turn's sources. When an answer uses RAG context, the assistant answers from the retrieved context and never writes `[KB-n]` labels, source ids, document names or file names. Those are stripped server-side, and sources only travel in message metadata.

### RAG Environment Variables

```env
RAG_POSTGRES_URL=
RAG_LOCAL_STORAGE_DIR=storage/rag_uploads
RAG_CHUNK_SIZE=1000
RAG_CHUNK_OVERLAP=150
RAG_EMBEDDING_MODEL=google/gemini-embedding-001
RAG_EMBEDDING_DIMENSION=768
RAG_RETRIEVAL_ENABLED=true
RAG_RETRIEVAL_TOP_K=5
RAG_RETRIEVAL_CANDIDATE_LIMIT=24
RAG_RETRIEVAL_CONTEXT_MAX_CHARS=6000
RAG_RETRIEVAL_MIN_SCORE=0.05
RAG_FULL_KNOWLEDGE_MAX_CHARS=6000
RAG_RERANK_CROSS_ENCODER_MODEL=cross-encoder/ms-marco-MiniLM-L-6-v2
RAG_RERANK_BATCH_SIZE=16
FIRECRAWL_API_KEY=
```

### Caching Environment Variables

```env
GUARDRAIL_CACHE_MAXSIZE=1000
EMBEDDING_CACHE_MAXSIZE=512
EMBEDDING_CACHE_TTL_SECONDS=300
CHATBOT_CACHE_TTL_SECONDS=60
```

- `GUARDRAIL_CACHE_MAXSIZE` — bounds the guardrail classifier's response cache. Scoped to that one client (it runs at `temperature=0.0` with a fixed prompt, so verdicts are deterministic); chat responses are never cached. `0` disables it.
- `EMBEDDING_CACHE_*` — memoizes RAG query embeddings by normalized query text.
- `CHATBOT_CACHE_TTL_SECONDS` — TTL for the per-request chatbot config read. It is only a backstop: apps/api invalidates explicitly via `DELETE /api/chat/chatbot-cache/{chatbot_id}` whenever a chatbot's config, tools or skills change. `0` bypasses the cache.

Prompt caching is handled at the gateway: `build_chat_model` sets OpenRouter's top-level `cache_control` for `anthropic/*` models (other providers cache implicitly), and `ChatbotConfigMiddleware` pins each conversation to one provider endpoint with `session_id` so the cache can actually be hit. A model on another provider gets none of these OpenRouter body fields; Claude on its own API gets the same top-level `cache_control`.

`POSTGRES_URL` can continue to point to the app/chatbot database. RAG ingest and retrieval use `RAG_POSTGRES_URL` first, then fall back to `POSTGRES_URL` only when `RAG_POSTGRES_URL` is not set.

### Startup

The FastAPI lifespan (`main.py`) runs at boot: it configures logging, fails fast on a bad `AGENT_PROMPT_PATH`, connects to Postgres (5 retries with backoff) and opens the asyncpg pool. A revision that cannot reach Postgres never goes live. Boot logs `system_prompt_loaded`, `db_connected` and `boot_completed`.

`ENABLE_INPROCESS_JOBS` (default `false`) starts the chunking heartbeat inside the API process. Leave it off when `apps/api` drives knowledge item ingest over Cloud Tasks, because a second consumer would race it on the item status and pay for embeddings twice.
