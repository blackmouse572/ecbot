import { ENUM_AWS_S3_ACCESSIBILITY } from 'src/modules/aws/enums/aws.enum';

export const MAINTENANCE_SCRIPTS = Symbol('MAINTENANCE_SCRIPTS');

/**
 * Optional seam: an overlay (the hosted edition) provides more scripts under
 * this token from a @Global() module, and they join Admin > Scripts. Their
 * keys are their own, not ENUM_MAINTENANCE_SCRIPT values.
 */
export const MAINTENANCE_EXTRA_SCRIPTS = Symbol('MAINTENANCE_EXTRA_SCRIPTS');

export const MAINTENANCE_LOCK_KEY_PREFIX = 'maintenance:lock';

export const MAINTENANCE_RUN_TIMEOUT = '600s';

// Just past the request and Cloud Run timeout (600s), so a run cut off by it
// frees the lock on its own soon after.
export const MAINTENANCE_LOCK_TTL_SECONDS = 11 * 60;

// How many recent runs to read when finding each script's last run.
export const MAINTENANCE_LAST_RUN_LOOKBACK = 100;

export const MAINTENANCE_S3_PUBLIC = {
    access: ENUM_AWS_S3_ACCESSIBILITY.PUBLIC,
};
export const MAINTENANCE_S3_PRIVATE = {
    access: ENUM_AWS_S3_ACCESSIBILITY.PRIVATE,
};

export const MAINTENANCE_ACCOUNT_TOKEN_FIELDS = [
    'accessToken',
    'refreshToken',
] as const;
