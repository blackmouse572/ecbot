# Dedicated AI inference service, fronted by the API

AI orchestration (LangChain/LangGraph, token streaming, the Python AI ecosystem, provider SDKs) has a different runtime, dependency set, and release cadence than the transactional NestJS API. We run inference as a **separate FastAPI service (`apps/ai`)** that the NestJS **`api`** fronts as a middleware — the browser and the platforms never call `ai` directly. Inference is _not_ embedded in the API and LLMs are _not_ called from Node.

## Considered options

- **Inference inside NestJS (Node LLM SDKs)** — one service to run, but couples AI iteration to API deploys, gives up the far richer Python AI tooling (LangGraph, embeddings, model SDKs), and mixes transactional and inference concerns. Rejected.
- **Separate Python AI service, API as middleware (chosen)** — independent scaling, deploy cadence, and runtime; best-in-class Python AI ecosystem; the API stays the single boundary for auth, rate limiting, and persistence. Cost: one internal network hop and a second service to operate.
- **Third-party hosted agent platform** — fastest to start, but vendor lock-in and weak control over AI safety, cost, and data residency. Rejected for a product whose safety/cost _is_ the moat.

## Consequences

- `api ↔ ai` is **synchronous HTTP with SSE streaming**; the API owns auth, rate limiting, and all writes that matter.
- The AI service must run with **least privilege** — it should not be able to read credential or billing tables it never needs.
- A **correlation id** must be propagated `api → ai` so a single message can be traced across the boundary (Sentry traces otherwise stop at the API).
- The AI service trusts the `chatbot_id` it is handed; the API must therefore never forward an unverified one (the tenant-isolation invariant).
