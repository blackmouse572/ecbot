# AI providers are chosen per instance, keys encrypted in the database

- **Status**: Accepted (2026-12)
- **Amends**: [ADR-0005](./0005-eccho-owned-llm-keys.md)

Every model call went through OpenRouter with one key from env, so a self-hoster without an OpenRouter account could not run Ecbot, and the hosted edition could not use a provider directly. A super admin now adds AI providers on the instance (OpenRouter, Claude, OpenAI, Google AI, Cloudflare Workers AI, AWS Bedrock, or any OpenAI-compatible service), and the same kind can be added more than once. Each provider is a row in `ai_providers`. Its key is tested by listing the provider's models (no tokens spent), then sealed with `SECRET_KEY`, the instance's one master key, using the same AES-256-GCM envelope as channel tokens with its own key id. A model setting names its provider by slug, `<slug>:<model>`. A bare OpenRouter id keeps meaning the default OpenRouter provider, so saved settings and agents need no migration. An `OPENROUTER_API_KEY` in env shows as a fixed provider and wins over a saved one. Only the API holds `SECRET_KEY`: the AI service fetches the opened keys from a system route.

## Considered Options

- **Keys in env per provider**: nothing to encrypt, but a self-hoster edits files and restarts for every key, and two keys of one kind need invented variable names.
- **Detect the provider from the key's prefix**: one paste box, but uncommon providers have no prefix and look-alike keys (`sk-`) belong to several vendors.
- **Per-workspace keys (BYOK)**: still rejected for the reasons in ADR-0005. Providers belong to the instance; workspaces never see or bring keys.

## Consequences

- Losing `SECRET_KEY` makes every saved provider key unreadable; changing it has the same effect. Back it up with the `.env` files.
- Jobs (model settings) are given out without asking: the first provider takes every job it can, later ones take only jobs with no working provider. Default models are picked from the provider's live model list, so they follow new models without a code change.
- Only OpenRouter has the Decisions API, so the decision job needs a fallback on any other provider.
- Hosted metering prices OpenRouter models only; a direct provider is unmetered until the hosted price table covers it.
