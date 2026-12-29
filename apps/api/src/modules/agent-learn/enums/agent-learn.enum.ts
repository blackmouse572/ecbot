export enum ENUM_AGENT_LEARN_RUN_STATUS {
    QUEUED = 'QUEUED',
    RUNNING = 'RUNNING',
    DONE = 'DONE',
    FAILED = 'FAILED',
    CANCELLED = 'CANCELLED',
}

/** The steps the app shows while a run works (L2 in the design). */
export enum ENUM_AGENT_LEARN_STEP {
    /** apps/api reads each channel's profile and chats. */
    READ = 'read',
    /** apps/ai: DECISION_MODEL chooses and scores. */
    CHOOSE = 'choose',
    /** apps/ai: WRITE_MODEL copies details with quotes. */
    EXTRACT = 'extract',
    /** apps/ai: quotes checked word for word. */
    CHECK = 'check',
    /** apps/ai: hard items looked at again, reasoning on. */
    ESCALATE = 'escalate',
    /** apps/ai: the greeting in the shop's own tone. */
    WRITE = 'write',
}

/** Why a run failed, for the app to explain. */
export enum ENUM_AGENT_LEARN_ERROR {
    /** No picked channel could be read, or none had anything to learn. */
    NOTHING_READ = 'NOTHING_READ',
    /** The workspace has no tokens left. */
    NO_TOKENS = 'NO_TOKENS',
    /** apps/ai failed or never answered. */
    AI_FAILED = 'AI_FAILED',
}
