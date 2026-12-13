/**
 * Left in the conversation when staff resolve it or switch the bot back on.
 * The bot reads it in its history, and AGENT.md <escalation> names its
 * label: what was handed over before it is handled, so the bot keeps
 * helping instead of handing the same matter over again.
 */
export const STAFF_HANDLED_NOTE =
    '[Handled by staff] Staff took care of what was handed over and switched you back on.';

/**
 * How far back a hand-back looks for customer messages staff left
 * unanswered: they come after the last reply from staff or the bot.
 */
export const HAND_BACK_RECENT_MESSAGES = 10;

/**
 * Token for what answers the messages staff left unanswered on a hand-back
 * (platform's MessageProcessorService). A token, not the class: importing
 * the class here would close an import cycle through ConversationService.
 */
export const HAND_BACK_PICKUP = 'HAND_BACK_PICKUP';

export interface HandBackPickup {
    pickUpUnanswered(
        conversationId: string,
        rows: { id: string; text?: string | null; dateSent: Date }[]
    ): Promise<void>;
}
