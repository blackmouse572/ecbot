# Eccho-owned LLM keys with token metering (no bring-your-own-key)

LLM access uses **Eccho-owned provider keys** (held by the AI service as platform secrets), and usage is **metered and billed via tokens**. Operators cannot bring their own LLM keys in this phase.

## Considered options

- **Bring-your-own-key (BYOK)** — operators pay providers directly. Attractive for cost transparency, but it breaks the token-metering business model, complicates support (their key, their rate limits, their outages), and pushes provider-key custody onto tenants. Rejected for MVP.
- **Eccho-owned keys + token metering (chosen)** — clean usage-based billing, central cost control and model selection, and a simpler operator experience (no provider account needed). Cost: Eccho carries provider spend and must meter accurately, prevent overdraft, and price above cost.

## Consequences

- Requires **token metering**, per-chatbot **budget caps**, low-balance alerts, and **graceful degradation** (fallback messages) when a workspace's balance is exhausted.
- Provider keys are **Eccho platform secrets** (host environment, never tenant data, never in the model context). Since ADR-0028 a super admin can also save them on the instance, encrypted in the database; they stay instance-level, never per workspace.
- Pricing must cover provider cost plus margin; model choice is an Eccho lever, not a tenant one.
- Metering sits on the hot path, so it must be **contention-safe** (atomic decrement / reserve model) under high-volume accounts.
