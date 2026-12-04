import { DurableObject } from "cloudflare:workers";

// Which connected workspace an OAuth grant's tool calls use. One object per
// grant (idFromName(grantId)). A Durable Object, not KV: switch_workspace is
// followed at once by calls that must see it, and KV reads may be stale for
// up to a minute. Forgotten 60 days after the last switch.
const KEEP_MS = 60 * 24 * 60 * 60 * 1000;

export class ActiveWorkspace extends DurableObject {
  async read(): Promise<string | null> {
    return (await this.ctx.storage.get<string>("id")) ?? null;
  }

  async write(workspaceId: string): Promise<void> {
    await this.ctx.storage.put("id", workspaceId);
    await this.ctx.storage.setAlarm(Date.now() + KEEP_MS);
  }

  async alarm(): Promise<void> {
    await this.ctx.storage.deleteAll();
  }
}
