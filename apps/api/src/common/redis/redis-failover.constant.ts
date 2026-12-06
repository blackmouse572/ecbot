/** Longest a Redis call may take before the caller gets its fallback answer. */
export const REDIS_FAILOVER_TIMEOUT_MS = 1000;

/** After a failed call, how long this instance answers from fallbacks without trying Redis. */
export const REDIS_FAILOVER_SKIP_MS = 30_000;

/** Most entries the in-process cache fallback holds before dropping the oldest. */
export const REDIS_FAILOVER_CACHE_MAX_ENTRIES = 5000;
