# Tool execution by credential class: tenant-credentials stay in `apps/api`, Eccho-owned stay in `apps/ai`

`apps/ai` runs as a **least-privileged** Python service (ADR 0003) and must not be able to read tenant credential or billing tables. Eccho's security model (PRD §10 / `CONTEXT.md` → _Untrusted input_) also requires that **tenant tool credentials and endpoints never enter the LLM's context window**. Tools whose execution depends on _tenant-owned_ credentials must therefore execute _outside_ the AI process.

We split tool execution by **credential class**:

- Tools backed by **tenant-owned credentials** (workspace-defined HTTP tools, workspace-installed Composio connections, workspace-supplied MCP servers) execute in **`apps/api`**. The AI service binds each enabled tool as a LangGraph `StructuredTool` whose body is a single HTTP call back to an internal endpoint on `apps/api`. The API resolves the tool, decrypts the credential, calls the external system, persists a `ToolInvocation` record, and returns the result to the AI service as untrusted text the LLM may use to compose its reply.
- Tools backed by **Eccho-owned credentials** (e.g. inference, embeddings, anything keyed by `LLM_API_KEY`/`EMBEDDING_API_KEY` env vars on the AI service itself) continue to execute **inside `apps/ai`**. Crossing them back through `apps/api` would buy no security and would add a hop per call.

## Considered options

- **Tools run in `apps/ai` directly (LangGraph-native), tenant credentials shipped per request** — minimum latency and the most idiomatic LangGraph code, but it crosses tenant tool credentials over the api↔ai boundary on every chat, breaks the least-privilege posture of ADR 0003, and would force every workspace-defined HTTP/MCP tool to be re-implemented in Python. Rejected.
- **Split execution (built-ins in API via callback, custom HTTP/MCP in AI)** — saves a hop for the custom kinds but the tenant-credential leakage argument still applies to them, and two execution paths means double the auditing, metering, and instrumentation. Rejected.
- **All tenant-credentialed tools in API, AI calls back (chosen)** — one execution layer for everything that touches a tenant secret; tenant credentials stay where they are already encrypted (issue #121's envelope format); `ToolInvocation` is written transactionally next to the work it logs. Cost: one extra api↔ai hop per tool call, small vs. LLM time.

## Tool taxonomy

The registry locks the kind set at **two values**:

- **HTTP** — a workspace-defined wrapper around an operator's own REST endpoint(s). UI label: "Custom API".
- **MCP** — a workspace-defined connection to a Model Context Protocol server.

A `BUILT_IN` kind was considered and **dropped during brainstorming**: built-in capabilities (order management, product lookup, appointment booking, FAQ) are already first-class services inside `apps/api` reached through structured prompt context and existing controllers — re-packaging them as `Tool` rows would have added a registry indirection without any operator-visible benefit. If a future built-in needs to participate in the LLM's tool-calling loop, it will be modelled as an `HTTP` row that points at an internal `apps/api` route, not as a third kind.

For the `MCP` kind, the registry stores a **provider** discriminator:

- `COMPOSIO` — installed via the Composio marketplace flow (OAuth callback in `apps/app`, credential exchanged and stored encrypted in `apps/api`).
- `ECCHO` — first-party MCP servers Eccho operates itself.
- `OPERATOR` — custom MCP server URLs the operator supplies directly (with their own auth header, if any).

Only **HTTP-based MCP transports** are supported (Streamable HTTP and the legacy SSE transport). **Stdio MCP transport is rejected**: Eccho runs in a hosted environment and cannot — and will not — spawn arbitrary operator-supplied processes inside its own pods. Operators who want a stdio-only MCP server must front it with an HTTP transport (e.g. `mcp-proxy`) and register the HTTP URL.

## Consequences

- A new internal route on `apps/api` (`POST /internal/tool/execute`) authenticated by the existing **`@ApiKeySystemProtected()`** decorator. The AI service presents a SYSTEM-type `ApiKey` row seeded from `AI_SERVICE_API_KEY` / `AI_SERVICE_API_SECRET` by `apps/api/src/migration/seeds/migration.api-key.seed.ts` (the `ai-service` key); the same mechanism the AI service already uses for every other internal callback. Not exposed to operators or platforms.
- On every chat invocation, the API computes the enabled-tool **manifest** (`name`, `description`, `input_schema` per tool) for the target chatbot and ships it to the AI service alongside the message. **No endpoints, no credentials, no tool config** ever travel with the manifest.
- The AI service binds each manifest entry as a `StructuredTool` whose handler is one HTTP call to `/internal/tool/execute` carrying `{ invocationId, toolId, args, correlationId }`. The correlation id from ADR 0003 propagates so a single tool call can be traced api → ai → api → external.
- The API is the single execution layer for tenant-credentialed tools: it looks up the tool config, decrypts any credentials, enforces per-tool timeout and retry, runs the call (HTTP fetch / MCP client), and writes `ToolInvocationEntity` in one transaction with the result.
- **Tool outputs are untrusted input.** They are returned to the AI service verbatim and shown to the LLM as a tool message. The existing **output guardrail** (PRD §10, issue #123) still scans the _final reply_ before it is sent. A separate guardrail pass on **raw tool outputs is deliberately _not_ added in this phase** — the output guardrail downstream is a sufficient cut-point for the threat model, and a per-call guardrail would add latency and cost on every tool invocation. Revisit if tool-output exfiltration becomes an observed attack pattern.
- Tool-call iterations are bounded per turn: the API sends `max_tool_iterations: 5` for live replies and follow-ups, and the AI service defaults to 10 when a caller sends none (as Test Chat does). Token metering (ADR 0005) keeps counting LLM input/output tokens across iterations as it does today; the HTTP body of a tool call is not metered.
- `ToolInvocation` rows are retention-bounded: hard-deleted after 30 days by `ToolInvocationPruneScheduler` (opted out of `DatabaseEntityBase` soft delete, since they are audit logs not domain entities).
- The `apps/ai` service can keep running with a DB role that cannot read `tool_credential` or workspace credential tables — the credential never reaches it.
