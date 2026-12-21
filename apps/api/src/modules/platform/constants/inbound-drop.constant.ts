/**
 * Structured log events for inbound platform messages that never reach a
 * reply. `inbound.dropped` is a fault (Sentry + warn); `inbound.skipped` is
 * the agent deliberately staying quiet (info log only), so a shop asking
 * "why no reply?" can be answered by searching Cloud Logging for the message
 * id. Neither carries message text.
 */
export const INBOUND_DROP_EVENT = 'inbound.dropped' as const;
export const INBOUND_SKIP_EVENT = 'inbound.skipped' as const;

/** Faults: something is broken, the platform team should look. */
export enum ENUM_INBOUND_DROP {
    /** The webhook signature did not match: wrong app secret, or a forged call. */
    SIGNATURE_REJECTED = 'signature_rejected',
    /** The Cloud Task could not be created; the platform will retry. */
    ENQUEUE_FAILED = 'enqueue_failed',
    /** No linked account for the page or bot the platform is writing to. */
    NO_ACCOUNT = 'no_account',
    /** Reconciliation found customer messages the webhook never delivered. */
    WEBHOOK_MISSED = 'webhook_missed',
    /**
     * A KakaoTalk skill call came without a callback: the shop's chatbot
     * block has Callback off, so the bot cannot answer within Kakao's 5 s.
     */
    KAKAO_CALLBACK_OFF = 'kakao_callback_off',
    /** A KakaoTalk callback that is not https on a kakao.com host: refused. */
    KAKAO_CALLBACK_INVALID = 'kakao_callback_invalid',
}

/** Deliberate silences: working as configured, logged for lookup only. */
export enum ENUM_INBOUND_SKIP {
    /** The channel is linked but has no agent. */
    NO_AGENT = 'no_agent',
    /** The agent is turned off, or its workspace is suspended. */
    AGENT_SILENCED = 'agent_silenced',
    /** The bot is switched off for this conversation (staff took over). */
    BOT_DISABLED = 'bot_disabled',
    /** The shop switched the bot off for the whole channel. */
    REPLIES_PAUSED = 'replies_paused',
    /**
     * The platform gave no way to answer this message (a KakaoTalk skill
     * request without a callback): stored for staff, no reply generated.
     */
    NO_REPLY_PATH = 'no_reply_path',
    /**
     * The account was deleted in Ecbot but the platform still sends its
     * events (e.g. a Facebook Page deleted before unlink unsubscribed it).
     */
    ACCOUNT_DELETED = 'account_deleted',
}

/**
 * The same drop for the same page goes to Sentry at most once per window,
 * across every api instance (a Redis claim). Every drop is still logged;
 * this only keeps a misconfigured page from spending the Sentry quota.
 */
export const INBOUND_DROP_REPORT_WINDOW_SECONDS = 60 * 60;

/** Claim key prefix for that window. */
export const INBOUND_DROP_CLAIM_PREFIX = 'inbound-drop';

/**
 * A reconciled message must be at least this old to count as missed by the
 * webhook, so one still on its way is not reported.
 */
export const WEBHOOK_MISSED_MIN_AGE_MS = 10 * 60 * 1000;
