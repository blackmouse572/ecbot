export const LEARN_CHAT_LIMIT = Symbol('LEARN_CHAT_LIMIT');

/**
 * Plan seam for the agent builder's learn step. Absent in the public build:
 * every workspace reads AGENT_LEARN_DEFAULT_CHATS chats per channel. Ecbot
 * Cloud provides it from the workspace's plan (Free reads 20).
 */
export interface LearnChatLimit {
    /** Chats read per channel. */
    getChatsPerChannel(workspaceId: string): Promise<number>;
}
