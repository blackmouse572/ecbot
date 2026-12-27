# Architecture decision records

One file per decision that is hard to reverse, surprising without context, and the result of a real trade-off. Format and bar: a short title and a paragraph on the context, the decision and why; add **Considered Options** or **Consequences** only when they say something the code doesn't. When the code moves on from an ADR, write a new one that lists the old approach under Considered Options and delete the old file. ADRs moved here from `eccho-ee` and `apps/api/docs/adr` keep the shape they were written in; new ones use the short format.

Engine decisions live here. Decisions about the hosted product (billing, hosting, analytics vendor, the open-core split) live in the private `eccho-ee` repository under `docs/adr/`. Both share one number sequence, so a number never means two things.

| #    | Decision                                                                                                | Where    |
| ---- | ------------------------------------------------------------------------------------------------------- | -------- |
| 0001 | [Conversation bot switch is separate from OPEN/RESOLVED](./0001-conversation-status-vs-bot-toggle.md)   | here     |
| 0002 | Postgres inbox for inbound messages: replaced by 0008                                                   | deleted  |
| 0003 | [Dedicated Python AI service, fronted by the API](./0003-dedicated-ai-inference-service.md)             | here     |
| 0004 | [One Postgres with pgvector, no vector database](./0004-single-postgres-pgvector.md)                    | here     |
| 0005 | [Ecbot-owned LLM keys with token metering, no BYOK](./0005-eccho-owned-llm-keys.md)                     | here     |
| 0006 | [Tool execution by credential class](./0006-tool-execution-in-api.md)                                   | here     |
| 0007 | BullMQ job as the inbound record: replaced by 0008                                                      | deleted  |
| 0008 | [Inbound Inbox on Cloud Tasks, edge receipt first](./0008-inbound-inbox-on-cloud-tasks.md)              | here     |
| 0009 | [Reconciled history is stored, not answered](./0009-reconciled-history-is-stored-not-answered.md)       | here     |
| 0010 | [Agent responses on the Vercel AI SDK stream protocol](./0010-vercel-ai-stream-protocol.md)             | here     |
| 0011 | No JobDispatcher seam: folded into 0008                                                                 | deleted  |
| 0012 | [Workspace-scoped ClientCredential for `/client`](./0012-workspace-client-credential.md)                | here     |
| 0013 | [Agent Skills by progressive disclosure](./0013-agent-skills-progressive-disclosure.md)                 | here     |
| 0014 | [Website widget on `/public` with a public key](./0014-website-widget-public-surface.md)                | here     |
| 0015 | Billing is provider-agnostic                                                                            | eccho-ee |
| 0016 | [Customer identity: ContactPoints and suggested merges](./0016-customer-identity-and-merge.md)          | here     |
| 0017 | [Agents built from a profile, compiled into the prompt](./0017-agent-profile-compiled-prompt.md)        | here     |
| 0018 | [In-process crons at most hourly, at :00](./0018-hourly-crons-so-the-database-sleeps.md)                | here     |
| 0019 | [Redis is optional at runtime](./0019-redis-is-optional-at-runtime.md)                                  | here     |
| 0020 | [Sentry for faults, logs for expected outcomes](./0020-sentry-for-faults-logs-for-skips.md)             | here     |
| 0021 | [Enterprise features plug into core seams](./0021-enterprise-features-plug-into-core-seams.md)          | here     |
| 0022 | [One-off scripts run from admin endpoints](./0022-one-off-scripts-run-from-admin.md)                    | here     |
| 0023 | [The MCP server is a separate Worker](./0023-mcp-server-is-a-separate-worker.md)                        | here     |
| 0024 | Open core: eccho-ee pins this repo as `core`                                                            | eccho-ee |
| 0025 | Production on Cloud Run, Neon and Upstash                                                               | eccho-ee |
| 0026 | PostHog for product analytics, in the overlay only                                                      | eccho-ee |
| 0027 | [The API channel authenticates with its own secret](./0027-api-channel-own-secret.md)                   | here     |
| 0028 | [AI providers are chosen per instance, keys encrypted in the database](./0028-instance-ai-providers.md) | here     |

0016 was eccho-ee's second 0006; 0008 and 0009 were `apps/api/docs/adr/` 0008 and 0009 (eccho-ee's 0008 and 0009, agent archetypes and templates, were replaced by 0017).
