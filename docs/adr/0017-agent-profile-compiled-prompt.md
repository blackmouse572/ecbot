# Agents are built from a structured profile, compiled into the prompt

- **Status**: Accepted (2026-11)
- **Replaces**: ADR-0008 (agent archetypes) and ADR-0009 (agent templates), deleted from eccho-ee `docs/adr/`; neither was built as written.

Shop owners are not prompt writers, so the agent builder asks them questions (business type, goals, facts, handoff rules, address style, opening hours) and stores the answers as a versioned `AgentProfile` (JSON on the chatbot). `compilePrompt` in `@repo/agent-blueprint` turns the profile into the agent's prompt (`generalKnowledge`), and the same package runs in `apps/app` (live preview while building) and `apps/api` (what gets saved), so the preview and the live agent always read the same text. Business types carry presets; a new type is a data change in the package, not a migration.

## Considered Options

- **Archetypes with behavior toggles** (ADR-0008) and **a first-class `AgentTemplateEntity` with a public gallery** (ADR-0009): more machinery than the shops needed; the toggles never shipped, and the gallery was never built. Dropped.
- **A free-form system prompt per agent**: still reachable through `extraInstructions`, but as the main path it gave shops bad agents and gave us no way to fix every agent's wording at once.

## Consequences

- Improving the wording of every builder agent is a package release plus a recompile, not a data migration. Stored profiles are not re-validated, so `compilePrompt` must tolerate old shapes (`migrateProfile`).
- User text in a profile is data, never structure: newlines and heading markers are flattened before it enters the prompt.
