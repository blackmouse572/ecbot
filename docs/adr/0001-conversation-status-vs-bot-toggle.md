# Split conversation bot-state from lifecycle status

A conversation previously had a single `status` enum (`AUTO` / `PAUSED` / `RESOLVED`) that conflated two independent ideas: _who is replying_ (bot vs. operator) and _is the thread done_ (open vs. closed). This produced confusing UX — "turn the bot off" (PAUSED) and "close" (RESOLVED) overlapped, and operators couldn't tell them apart. We split it into a boolean `botEnabled` (who replies) plus a two-value `status` (`OPEN` / `RESOLVED`), so the bot toggle and the lifecycle are orthogonal.

## Considered options

- **Keep the single enum** — simpler schema, but the conflation is exactly what caused the UX confusion, and it can't represent "bot off but not escalated" vs "bot off because escalated."
- **Split into two fields** (chosen) — `botEnabled` (manual takeover, quiet) is distinct from escalation (auto, alarmed via `handoffAt`), and from `RESOLVED` (archived). Each combination maps to a clear inbox state.

## Consequences

- Requires a data migration mapping `AUTO → (OPEN, bot on)`, `PAUSED → (OPEN, bot off)`, `RESOLVED → (RESOLVED, bot on)` — hence hard to reverse cheaply once live.
- The bot-reply gate keys off `botEnabled` instead of status. Resolving or reopening resets to a clean slate (bot on, handoff cleared); an inbound message on a `RESOLVED` conversation reopens it as a new episode.
- Auto-escalation (fallback threshold / handoff keywords) is deliberately distinguished from manual bot-off: only escalation stamps `handoffAt` and notifies operators.
