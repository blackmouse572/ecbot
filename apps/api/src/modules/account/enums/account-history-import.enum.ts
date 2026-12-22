/**
 * Where a channel's import of old messages stands. Persisted and sent to the
 * app, so add values, never rename them.
 */
export enum ENUM_ACCOUNT_HISTORY_IMPORT_STATUS {
    /** Chosen, but the channel has no agent yet: nothing is stored without one. */
    WAITING_AGENT = 'WAITING_AGENT',
    /**
     * Ready, but the workspace is importing another channel: one import runs
     * at a time per workspace, and this one starts when that one ends.
     */
    QUEUED = 'QUEUED',
    RUNNING = 'RUNNING',
    /** The platform asked us to slow down; the import resumes by itself. */
    PAUSED = 'PAUSED',
    /** Stopped because the workspace reached its plan's customer limit. */
    FULL = 'FULL',
    DONE = 'DONE',
    /** Stopped after repeated errors (an expired page token, say). */
    FAILED = 'FAILED',
}
