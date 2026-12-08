# Customer identity: ContactPoints under a human, with suggested-match merging

Eccho needs a persistent representation of _the human behind a chat_ so the agent can personalize across conversations and operators can classify customers (tags like `Hot lead` / `VIP`). Today the platform-specific sender identity (`senderId`, `senderName`, `senderAvatar`) lives denormalized on **Conversation** and dies with it — there is no entity that survives across threads. We promote the human to a first-class **Customer** entity, give each platform identity its own **ContactPoint** under that Customer, and link Customers when phone or email matches via an operator-confirmed **Customer Merge Suggestion**. Cross-platform identity is achieved by _suggested_ merge, not silent auto-merge.

## Considered options

- **Per-account Customer** — one Customer per (workspace, account, senderId). Simplest, but the same human messaging two Pages of one workspace stays two Customers; no cross-account memory; defeats the whole feature.
- **Per-platform Customer with auto-merge on phone/email** — same key as below, but silently merges whenever phone or email matches. Clean in theory; in practice Vietnamese phone numbers are widely shared (family, shop, helper), so silent merges union unrelated humans' chat history and profile fields. Hard to detect, hard to unmerge once the agent has read across.
- **Per-platform Customer with suggested-match merge (chosen)** — one Customer per (workspace, platform, externalSenderId); a phone or email match surfaces as a `CustomerMergeSuggestion` for the operator. Operator picks the survivor, resolves field conflicts, and gets unmerge if they regret it. Agent sees only confirmed unions, never pending suggestions.
- **Manual-merge only** — phone/email match never produces a suggestion; operator merges by hand. Safest, but the agent never gets the unified context the feature exists to provide.

## Consequences

- Conversations key on `(chatbot, account, contactPoint)`. **ContactPoint** identifies the human's platform identity; **Account** stays in the key so replies route through the right Page / OA / Shop.
- Sender profile fields (display name, avatar, fetched-at) move from Conversation to ContactPoint. The old columns survive temporarily as a read-fallback and are dropped in a follow-up migration after backfill validation.
- Merging is a write to the survivor and a soft-delete (`mergedIntoCustomerId`) on the loser; all of the loser's ContactPoints and Conversations reparent to the survivor. Unmerge restores by reversing both moves. The loser row is never hard-deleted, so unmerge stays cheap.
- Cross-platform identity hinges on operator action — we accept latency between "phone first appears on platform A" and "agent sees the unified Customer" in exchange for never silently unioning unrelated humans.
- Tag schema carries `triggersHandoff`. When the agent applies such a tag mid-turn it reuses the existing **Escalation** path (botEnabled off, operator notified) — keeping real-time concerns on the rails defined by ADR 0001 and confining analytical tagging to a background classifier (end of conversation: explicit `RESOLVED` or 30 min of inbound silence).
- Agent reads and writes Customer state through internal **system tools** — a separate code path from the user-configurable Tool Registry planned in Phase 10. System tools are hardcoded in the agent factory, invisible to operators, and have no `ToolEntity` rows. Bringing them into the Tool Registry is only revisited if operators ever need to disable them per chatbot.
- Always-on context injected into the model is bounded (~250 tokens: name, language, profile summary, applied tag names, workspace tag catalog). Rich profile data is fetched on demand via `getCustomerField`/`listCustomerFields` so token cost does not grow with a Customer's history.
