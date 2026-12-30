export enum ENUM_AGENT_LEARN_STATUS_CODE_ERROR {
    NOT_FOUND = 5930,
    /** The workspace already has a run working: one at a time. */
    IN_PROGRESS = 5931,
    /** No picked channel, or one that is not the workspace's. */
    NO_CHANNEL = 5932,
    /** A picked channel's platform cannot be read (yet). */
    CHANNEL_UNSUPPORTED = 5933,
    /** The workspace has no tokens left. */
    NO_TOKENS = 5934,
    /** The agent to link is not in the run's workspace. */
    CHATBOT_NOT_FOUND = 5935,
}
