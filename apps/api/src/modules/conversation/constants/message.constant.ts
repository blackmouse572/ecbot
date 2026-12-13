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

/** How long switching the bot on waits for those messages to be queued. */
export const HAND_BACK_PICKUP_WAIT_MS = 5000;
