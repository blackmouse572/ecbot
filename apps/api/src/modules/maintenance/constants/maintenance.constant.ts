export const MAINTENANCE_SCRIPTS = Symbol('MAINTENANCE_SCRIPTS');

export const MAINTENANCE_LOCK_KEY_PREFIX = 'maintenance:lock';

// Longer than the Cloud Run request timeout (600s), so a run cut off by it
// still frees the lock on its own.
export const MAINTENANCE_LOCK_TTL_SECONDS = 15 * 60;

// How many recent runs to read when finding each script's last run.
export const MAINTENANCE_LAST_RUN_LOOKBACK = 100;
