/**
 * How far back the reconciliation scheduler looks when polling platform APIs.
 * 25h puts us just past Messenger's ~24h webhook retry window — the last-resort
 * backstop (ADR-0002 + ADR-0007).
 */
export const RECONCILE_LOOKBACK_SECONDS = 25 * 60 * 60;

/**
 * Each sweep reads back to the previous sweep of the same account, minus this
 * overlap, so a message sent while the last sweep was running isn't skipped.
 */
export const RECONCILE_OVERLAP_SECONDS = 10 * 60;

/**
 * One sweep per hour across every API instance (the cron fires on each).
 * Shorter than the hour so the next sweep is never blocked by a stale lock.
 */
export const RECONCILE_SWEEP_LOCK_SECONDS = 50 * 60;

/** Redis key prefix for the sweep lock and the per-account last-sweep time. */
export const RECONCILE_STATE_KEY_PREFIX = 'inbound-reconcile';
