/** Signature header the webhook receiver verifies the payload with. */
export const INTEGRATION_WEBHOOK_SIGNATURE_HEADER = 'x-eccho-signature';

/** Signed alongside the body so a captured request can't be replayed. */
export const INTEGRATION_WEBHOOK_TIMESTAMP_HEADER = 'x-eccho-timestamp';

export const INTEGRATION_WEBHOOK_TIMEOUT_MS = 10_000;

export const INTEGRATION_WEBHOOK_SECRET_PREFIX = 'whsec_';

/** Platform events are for the operator, never for a workspace's webhook. */
export const INTEGRATION_PLATFORM_EVENT_PREFIX = 'platform.';

/** Same shape as the token check in `TelegramOAuthService`. */
export const INTEGRATION_TELEGRAM_TOKEN_PATTERN = /^\d+:[A-Za-z0-9_-]{35,}$/;

export const INTEGRATION_TELEGRAM_TIMEOUT_MS = 10_000;
