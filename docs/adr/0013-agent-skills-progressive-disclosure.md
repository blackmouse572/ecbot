# 0013 — Agent Skills via progressive disclosure

> **Status:** Accepted

## Context

Agents (`create_agent` per `Chatbots`, LangChain/LangGraph in `apps/ai`) extend
their abilities through **Tools** — single callable functions (HTTP/MCP) executed
in `apps/api` (see [0006-tool-execution-in-api](0006-tool-execution-in-api.md)).
Operators also need to give an agent **procedural know-how**: reusable
instructions that teach it _how_ to handle a kind of request using the tools it
already has (e.g. "when a customer asks for a refund: apologize → ask for the
order code → …"). This is different from a tool: it is text, not a callable.

We adopt the open **Agent Skills** format (originally Anthropic's): a skill is a
`name` + `description` + a body of markdown instructions. The question is how the
agent consumes skills at runtime, where the body is stored, and how builtin
(Eccho-authored) skills relate to workspace-authored ones.

## Considered options

**Runtime delivery**

1. _Static injection_ — concatenate every attached skill's body into the system
   prompt at agent-build time. Simple and deterministic, but token cost grows
   with every attached skill and all bodies sit in context whether used or not.
2. _Progressive disclosure_ — the agent sees only each skill's name+description
   (cheap discovery); a single `load_skill(slug)` tool pulls the full body into
   context on demand (activation). Scales to many skills; costs tokens only when
   a skill is actually used. Adds one round-trip and risks the model
   under-triggering.
3. _Retrieval_ — embed the turn and select top-k skills to inject. Most complex;
   needs pgvector for skills; hard to make deterministic.

**Storage**

- _DB text column_ — instructions live in Postgres. Simple; but `apps/ai` would
  carry large bodies in every chatbot fetch.
- _S3 object_ — instructions live on S3 (Cloudflare R2); DB holds metadata + an
  embedded pointer. Discovery reads DB only; activation fetches from S3.

**Builtin skills**

- _Link_ — a chatbot attaches directly to the shared builtin row; Eccho edits
  propagate to everyone; no per-workspace customization.
- _Copy-on-add (template)_ — adding a builtin clones it into a workspace-owned,
  editable skill (new row + copied S3 object); Eccho edits do not propagate.

## Decision

- **Progressive disclosure.** A single `load_skill(slug)` tool is added to every
  agent alongside `build_tools(...)`. Its description lists the attached skills'
  `slug: description` (discovery); calling it returns the body (activation).
- **S3 storage.** The instructions body lives on S3 at
  `skills/{workspaceId|builtin}/{slug}.md`; the DB row (`skills` table) holds
  metadata + an embedded `AwsS3Entity` pointer. `apps/ai` fetches the body
  **lazily** inside `load_skill` (MinIO/R2 client, explicit region to avoid a
  slow bucket-location probe) and **memoizes** it for the life of the cached
  agent. Discovery uses DB metadata only.
- **Builtin templates are copy-on-add.** Builtin skills are rows with
  `workspace_id = NULL`, managed by admins. A workspace _clones_ a template into
  an editable, workspace-owned skill; only workspace-owned skills attach to a
  chatbot. There is **no** "protected/use-only" class — every builtin is a
  copyable, editable template. The handoff/followup _mechanisms_ stay as system
  tools; they are not modeled as skills.
- **Trust.** A skill body is trusted like the operator-authored system prompt
  (operator responsibility); it is not sanitized on load. The always-on
  guardrail core in `AGENT.md` still applies.

## Consequences

- Small context footprint: only name+description per attached skill sit in
  context until a skill is loaded.
- One extra round-trip + first-load S3 latency per activation; `load_skill` wraps
  the fetch in a timeout and degrades gracefully ("skill temporarily
  unavailable") rather than breaking the turn.
- The body lives outside the DB, so agent-cache invalidation keys on the
  `skills`/`chatbot_skills` `updated_at` columns, and create/update do a
  dual-write (S3 first, then DB, with best-effort S3 cleanup on DB failure).
- Progressive disclosure can under-trigger (the model may not call `load_skill`);
  mitigated by strong descriptions.
- Copy-on-add duplicates data per workspace and does not propagate Eccho updates
  — an accepted trade for full workspace customization.
