import { ENUM_CUSTOMER_MESSAGE_BLOCK } from '@app/modules/customer/enums/customer-message-block.enum';
export const FOLLOWUP_QUEUE = 'followup';

/** Cloud Task name prefix; the suffix is the `followups` row id. */
export const FOLLOWUP_TASK_PREFIX = 'followup-';

/** `outcome_reason` is varchar(255); error messages can be far longer. */
export const OUTCOME_REASON_MAX_LENGTH = 255;

/**
 * Hard cap on concurrent pending follow-ups per conversation. Without this a
 * prompt-injected bot can schedule unbounded proactive messages to a customer
 * (spam) and burn AI-generation quota when they all fire.
 */
export const MAX_PENDING_FOLLOWUPS_PER_CONVERSATION = 5;

/** A bot has no business scheduling further out than 30 days. */
export const FOLLOWUP_MAX_AHEAD_MINUTES = 43_200;

/** A wall-clock follow-up must be at least this far ahead to be accepted. */
export const FOLLOWUP_MIN_LEAD_MINUTES = 1;

/** Tool results the follow-up turn sees: the newest, each cut short. */
export const FOLLOWUP_TOOL_RESULTS_LIMIT = 8;
export const FOLLOWUP_TOOL_RESULT_MAX_CHARS = 300;

/**
 * How far before scheduling the follow-up turn looks for tool results: the
 * booking can come earlier in the same turn, or before an earlier follow-up
 * this one replaced.
 */
export const FOLLOWUP_TOOL_LOOKBACK_MS = 24 * 60 * 60_000;

export enum ENUM_FOLLOWUP_PROCESS {
    FIRE = 'fire',
}

export enum ENUM_FOLLOWUP_STATUS {
    SCHEDULED = 'SCHEDULED',
    COMPLETED = 'COMPLETED',
    SKIPPED = 'SKIPPED',
    FAILED = 'FAILED',
    CANCELLED = 'CANCELLED',
}

/** Why a fired followup produced no message — stored on `outcomeReason`. */
export enum ENUM_FOLLOWUP_SKIP_REASON {
    CONVERSATION_MISSING = 'conversation_missing',
    BOT_DISABLED = 'bot_disabled',
    CONVERSATION_RESOLVED = 'conversation_resolved',
    CHATBOT_MISSING = 'chatbot_missing',
    TOKEN_QUOTA_EXHAUSTED = 'token_quota_exhausted',
    REPLIES_PAUSED = 'replies_paused',
    /** A bot-started nudge whose customer wrote again before it went out. */
    CUSTOMER_REPLIED = 'customer_replied',
    /** The customer opted out ("dừng"): no message we start goes to them. */
    CUSTOMER_STOPPED = 'customer_stopped',
    /** The customer is marked Khó chịu: no message we start goes to them. */
    CUSTOMER_HOSTILE = 'customer_hostile',
    /** A bot-started nudge to a customer on Tạm ngưng. */
    CUSTOMER_PAUSED = 'customer_paused',
    /** A bot-started nudge held back: we messaged them in the last 20 hours. */
    CONTACTED_TODAY = 'contacted_today',
    /** The turn ran but nothing reached the customer (blocked or failed). */
    NOTHING_SENT = 'nothing_sent',
}

/** How a blocked customer (customerMessageBlock) shows on a follow-up. */
export const FOLLOWUP_SKIP_REASON_BY_BLOCK: Record<
    ENUM_CUSTOMER_MESSAGE_BLOCK,
    ENUM_FOLLOWUP_SKIP_REASON
> = {
    [ENUM_CUSTOMER_MESSAGE_BLOCK.STOPPED]:
        ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_STOPPED,
    [ENUM_CUSTOMER_MESSAGE_BLOCK.HOSTILE]:
        ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_HOSTILE,
    [ENUM_CUSTOMER_MESSAGE_BLOCK.PAUSED]:
        ENUM_FOLLOWUP_SKIP_REASON.CUSTOMER_PAUSED,
};

/**
 * Statuses a followup can still leave: it has not been delivered yet. FAILED is
 * in here because Cloud Tasks retries a 5xx — treating it as terminal would
 * make the retry short-circuit instead of trying the delivery again.
 */
export const PENDING_FOLLOWUP_STATUSES: ENUM_FOLLOWUP_STATUS[] = [
    ENUM_FOLLOWUP_STATUS.SCHEDULED,
    ENUM_FOLLOWUP_STATUS.FAILED,
];

/**
 * The bot's nudge to a customer who asked the price and did not buy. Its
 * follow-up `reason` starts with this, then the product group id or "shop".
 */
export const ABANDONED_INTENT_REASON_PREFIX = 'abandoned_intent';

/** No hour named and no habit seen: 20:00, when most shoppers read. */
export const ABANDONED_INTENT_DEFAULT_HOUR = 20;

/** Never sooner than this after the customer's last message. */
export const ABANDONED_INTENT_MIN_AFTER_CUSTOMER_MINUTES = 120;

/** Never sooner than this after the classifier decides. */
export const ABANDONED_INTENT_MIN_LEAD_MINUTES = 30;

/** A shop with no opening hours is nudged only from 08:00 to 21:00. */
export const ABANDONED_INTENT_QUIET_UNTIL_HOUR = 8;
export const ABANDONED_INTENT_QUIET_FROM_HOUR = 21;

/** A nudge is a same-day thing: one day at most, even where free longer. */
export const ABANDONED_INTENT_WINDOW_MAX_HOURS = 24;

/** Sent this long before the free window closes, so a retry still fits. */
export const ABANDONED_INTENT_WINDOW_MARGIN_HOURS = 1;

export const ABANDONED_INTENT_SLOT_MINUTES = 15;
