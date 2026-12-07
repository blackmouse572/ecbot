/** Longest a Redis call may take before the caller gets its fallback answer. */
export const REDIS_FAILOVER_TIMEOUT_MS = 1000;

/** After a failed call, how long this instance answers from fallbacks without trying Redis. */
export const REDIS_FAILOVER_SKIP_MS = 30_000;

/** Most entries one in-process fallback map holds before dropping the oldest. */
export const REDIS_FAILOVER_MEMORY_MAX_ENTRIES = 5000;

/** Most writes made on a fallback that are kept to replay into Redis once it is back. */
export const REDIS_FAILOVER_REPLAY_MAX = 10_000;

/** Reconnect delay grows by this much per attempt, up to REDIS_FAILOVER_SKIP_MS. */
export const REDIS_RECONNECT_STEP_MS = 500;

/** Names the two clients, each with its own failover state and Sentry tag. */
export enum ENUM_REDIS_FAILOVER_CLIENT {
    QUEUE = 'queue',
    CACHE = 'cache',
}

/** Injection token of the cache client's failover state (the queue client's is RedisFailoverService itself). */
export const REDIS_FAILOVER_CACHE = 'REDIS_FAILOVER_CACHE';
