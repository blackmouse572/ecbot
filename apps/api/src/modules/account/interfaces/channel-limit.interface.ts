export const CHANNEL_LIMIT = Symbol('CHANNEL_LIMIT');

/**
 * Channel seam. Absent in the public build: workspaces connect any number of
 * channels. Ecbot Cloud provides it from the workspace's current plan, read
 * on every connect so a plan change applies at once.
 */
export interface ChannelLimit {
    /** Channels the workspace may have connected; null means unlimited. */
    getChannelLimit(workspaceId: string): Promise<number | null>;
}
