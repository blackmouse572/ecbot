# Workspace-scoped ClientCredential, separate from the global API key

> **Status:** accepted

Eccho already ships the ace-nestjs boilerplate global API key (`ApiKeyEntity`, types `SYSTEM`/`DEFAULT`, admin-managed, no workspace or owner) guarded by `ApiKeyXApiKeyGuard`. We now need a second, different thing: a **workspace-owned** key so a third-party client (website chat widget, MCP client, chat adapter) can call Eccho on behalf of a **Workspace**. Operators must create, name, set an expiry, rotate, and revoke these themselves — none of which the global key supports.

The obvious move is to extend `ApiKeyEntity` (add a nullable workspace + owner + a new type) and reuse its guard/service. We chose not to.

## Decision

Build a **separate** `client-credential` module with its own `ClientCredentialEntity`, distinct from the global `ApiKeyEntity`. Key properties:

- **Workspace-level tenancy, derived from the key.** A credential belongs to exactly one **Workspace** (FK + `createdBy`), and does **not** bind to a single **Chatbot**. Third parties reach a new router prefix **`/client`** (`RoutesClientModule`) guarded by a ClientCredential `x-api-key` guard that resolves the owning workspace from the credential and sets `request.workspace`. Unlike `/workspace/:workspace/...`, there is **no `:workspace` URL param** — the tenant comes from the credential, not the path.
- **Management stays JWT + CASL.** Operators CRUD credentials under `/workspace/:workspace/client-credential` (CASL subject `CLIENT_CREDENTIAL`): list, create, rename, set-expiry, rotate, revoke.
- **Hash-only secret, no recovery.** Store `sha256(key:secret)`; the secret is shown once at create and again only on rotate, never recoverable at rest. Re-copy is intentionally not offered.
- **Revoke = soft-delete.** The guard's active-key lookup filters soft-deleted rows, so a revoked credential stops working immediately.

Scope of the first cut is the **auth + management layer only** — the website-chat / MCP / chat-adapter endpoints that consume `/client` are separate later work.

## Consequences

- Two API-key concepts coexist on purpose. `ApiKeyEntity` = Eccho's global/system key (admin surface); `ClientCredentialEntity` = tenant-owned third-party key (workspace surface). Keep them separate — do not merge the tables or share the guard. Glossary term: **Client credential** (CONTEXT.md, Trust & secrets).
- The `/client` surface is a public URL contract. A future reader will notice it has no `:workspace` param and must understand tenancy is key-derived — that is by design, not an omission.
- Hash-only + no re-copy follows industry norm (GitHub/Stripe): a lost secret is rotated, not re-revealed. Do not add recoverable/encrypted secret storage unless a genuine re-copy product requirement returns — that would be a real security posture change (secret recoverable at rest) and should reopen this ADR.
- Because a credential is workspace-wide (not chatbot-bound), any consuming endpoint that needs a specific **Chatbot** must resolve it per-request under the credential's workspace, checked server-side.
- If a strong need emerges to bind a credential to a single **Chatbot** (least-privilege), that is an additive nullable FK on `ClientCredentialEntity` — revisit then, not now.
