/**
 * Channels whose events are only ever skipped (no agent linked, or deleted)
 * are remembered by page/bot id, so their events skip without a database
 * read. A busy Page connected with no agent sent ~4,000 events a day, and the
 * read for each one kept the database from ever scaling to zero.
 */
export const INBOUND_ACCOUNT_SKIP_KEY_PREFIX = 'inbound-account-skip';

/**
 * Every account write clears the entry (InboundAccountSkipCacheSubscriber),
 * so this is only the safety net for raw SQL writes that bypass the ORM. An
 * hour matches the hourly cron wake, so a remembered channel costs no extra
 * wake.
 */
export const INBOUND_ACCOUNT_SKIP_TTL_MS = 60 * 60 * 1000;

/**
 * An account written inside a transaction is flushed before the commit, so
 * an event read in between still sees the old row and can remember it again.
 * The entry is cleared a second time after this delay, once the commit has
 * landed.
 */
export const INBOUND_ACCOUNT_SKIP_RECHECK_MS = 10_000;
