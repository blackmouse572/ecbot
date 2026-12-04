// Stands in for the workerd-only `cloudflare:workers` module under vitest's
// node environment. @cloudflare/workers-oauth-provider only checks whether a
// handler extends WorkerEntrypoint; ours are plain fetch handlers.
export class WorkerEntrypoint {}

export class DurableObject<Env = unknown> {
  constructor(
    protected ctx: DurableObjectState,
    protected env: Env,
  ) {}
}
