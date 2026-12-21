import { ENUM_POLICY_SUBJECT } from '@app/modules/policy/enums/policy.enum';
import { ENUM_WORKSPACE_EVENT } from '../enums/workspace-event.enum';

/** Signature header the webhook receiver verifies the payload with. */
export const INTEGRATION_WEBHOOK_SIGNATURE_HEADER = 'x-eccho-signature';

/** Signed alongside the body so a captured request can't be replayed. */
export const INTEGRATION_WEBHOOK_TIMESTAMP_HEADER = 'x-eccho-timestamp';

export const INTEGRATION_WEBHOOK_TIMEOUT_MS = 10_000;

/** Leaves room for the text around the name in a notice's 255-character title. */
export const INTEGRATION_WEBHOOK_NAME_MAX_LENGTH = 100;

export const INTEGRATION_WEBHOOK_URL_MAX_LENGTH = 2048;

export const INTEGRATION_WEBHOOK_SECRET_PREFIX = 'whsec_';

/** Platform events are for the operator, never for a workspace's webhook. */
export const INTEGRATION_PLATFORM_EVENT_PREFIX = 'platform.';

/** Same shape as the token check in `TelegramOAuthService`. */
export const INTEGRATION_TELEGRAM_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{35,}$/;

export const INTEGRATION_TELEGRAM_TIMEOUT_MS = 10_000;

/** Works out who hears about an event. */
export const INTEGRATION_EVENT_QUEUE = 'integration-event';

/** Sends one event to one destination. */
export const INTEGRATION_DELIVERY_QUEUE = 'integration-delivery';

/** A webhook that fails this long without one success is turned off. */
export const INTEGRATION_WEBHOOK_DISABLE_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/** `lastError` for a failure whose own text may hold a secret. */
export const INTEGRATION_UNEXPECTED_ERROR = 'Unexpected error';

/**
 * What a member's role must cover, all of it, to hear about an event. Empty
 * means active membership is enough: only the owner is a recipient. Null is a
 * platform event, which no workspace role can read.
 */
export const INTEGRATION_EVENT_SUBJECTS: Record<
    ENUM_WORKSPACE_EVENT,
    ENUM_POLICY_SUBJECT[] | null
> = {
    [ENUM_WORKSPACE_EVENT.CONVERSATION_HANDOFF]: [
        ENUM_POLICY_SUBJECT.CONVERSATION,
    ],
    [ENUM_WORKSPACE_EVENT.CUSTOMER_TAGGED]: [ENUM_POLICY_SUBJECT.CONVERSATION],
    [ENUM_WORKSPACE_EVENT.CHANNEL_FAILING]: [ENUM_POLICY_SUBJECT.ACCOUNT],
    [ENUM_WORKSPACE_EVENT.CHANNEL_RECOVERED]: [ENUM_POLICY_SUBJECT.ACCOUNT],
    [ENUM_WORKSPACE_EVENT.KNOWLEDGE_FAILED]: [
        ENUM_POLICY_SUBJECT.KNOWLEDGE_BASE,
    ],
    [ENUM_WORKSPACE_EVENT.PURCHASE_NEEDS_CONFIRMATION]: [
        ENUM_POLICY_SUBJECT.ORDER,
        ENUM_POLICY_SUBJECT.CONVERSATION,
    ],
    [ENUM_WORKSPACE_EVENT.TOKENS_LOW]: [],
    [ENUM_WORKSPACE_EVENT.PLAN_EXPIRING]: [],
    [ENUM_WORKSPACE_EVENT.PLAN_EXPIRED]: [],
    [ENUM_WORKSPACE_EVENT.PLATFORM_WORKSPACE_CREATED]: null,
    [ENUM_WORKSPACE_EVENT.PLATFORM_PAYMENT_SUCCEEDED]: null,
    [ENUM_WORKSPACE_EVENT.PLATFORM_PAYMENT_FAILED]: null,
    [ENUM_WORKSPACE_EVENT.PLATFORM_SUBSCRIPTION_CANCELED]: null,
    [ENUM_WORKSPACE_EVENT.PLATFORM_WAITLIST_JOINED]: null,
    [ENUM_WORKSPACE_EVENT.PLATFORM_CHANNEL_OUTAGE]: null,
};

/** Muted on a member's first link, because they fire often. */
export const DEFAULT_MUTED_EVENTS: ENUM_WORKSPACE_EVENT[] = [
    ENUM_WORKSPACE_EVENT.CUSTOMER_TAGGED,
];
