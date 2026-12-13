/** Where a question the bot could not answer stands for the owner. */
export enum ENUM_KNOWLEDGE_GAP_STATUS {
    /** Shown on the dashboard under "Thiếu kiến thức". */
    OPEN = 'OPEN',
    /** The owner wrote the answer into the agent's FAQ item. */
    ADDED = 'ADDED',
    /** The owner skipped it; it never shows again. */
    DISMISSED = 'DISMISSED',
}
