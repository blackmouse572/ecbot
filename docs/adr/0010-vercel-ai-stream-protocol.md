# Agent responses on the Vercel AI SDK data-stream protocol

> **Status:** accepted — related to [ADR-0003](./0003-dedicated-ai-inference-service.md).

`apps/ai` streams agent responses over SSE using a **custom, eccho-specific event vocabulary** (`text`, `think-text`, `tool-call-start`, `tool-call-result`, `guardrail-block`, `done`, `error`). Every consumer — `apps/api`'s `streaming-delivery.service.ts`, the preview console, any future first-party UI — has to speak that private dialect, and no third-party chat client can render an eccho agent without a custom adapter. As the engine grows into a general agent framework, the response protocol should be a **standard** so any client can consume it.

We **adopt the Vercel AI SDK data-stream protocol** as the wire format for agent responses. Its typed parts (text, tool-call, tool-result, reasoning, finish) map almost 1:1 to eccho's existing events, and it is the format a large client ecosystem (`useChat`, assistant-ui, …) already renders out of the box.

## Considered options

- **OpenAI-compatible `/v1/chat/completions`** — lets any `openai`-SDK client point at eccho as a drop-in endpoint. Good for programmatic/backend interop, but it does not natively carry reasoning, guardrail, or tool-thinking richness, and the interop goal here is chat **UIs**, not backend drop-in. Rejected as the primary target (could be added later as a second serializer if backend interop is ever needed).
- **Keep the custom event vocabulary** — no interop; every client needs a bespoke adapter. Rejected.
- **Vercel AI SDK data-stream protocol (chosen)** — standard SSE part types matching our existing events; broad frontend-client support; minimal mapping work.

## Consequences

- `apps/ai` serializes its agent stream to the Vercel data-stream format; `apps/api` and `apps/app` consume typed parts instead of the private event names. The internal event model can remain the canonical source and be serialized to the wire format at the edge.
- Hiding tool activity from a customer-facing channel is a filter on typed parts (drop the tool-call, tool-result and reasoning parts), so the operator console can always receive them.
- The AI service's documented **Chat Stream Events** (in `apps/ai/README.md`) are superseded by the Vercel part types once this lands.
