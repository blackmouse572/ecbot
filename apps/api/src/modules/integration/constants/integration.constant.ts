/** Signature header the webhook receiver verifies the payload with. */
export const INTEGRATION_WEBHOOK_SIGNATURE_HEADER = 'x-eccho-signature';

/** Signed alongside the body so a captured request can't be replayed. */
export const INTEGRATION_WEBHOOK_TIMESTAMP_HEADER = 'x-eccho-timestamp';

export const INTEGRATION_WEBHOOK_TIMEOUT_MS = 10_000;

export const INTEGRATION_WEBHOOK_SECRET_PREFIX = 'whsec_';

/** Platform events are for the operator, never for a workspace's webhook. */
export const INTEGRATION_PLATFORM_EVENT_PREFIX = 'platform.';
