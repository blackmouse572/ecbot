/** Steps in a send, branches included. */
export const MARKETING_STEPS_MAX = 20;

/** Tin 2 and on, so a send has at most this many plus Tin 1. */
export const MARKETING_FOLLOW_UPS_MAX = 4;

/** The longest Chờ, in hours (30 days). */
export const MARKETING_WAIT_MAX_HOURS = 720;

/** Customers whose next step is due, read per scheduler run. */
export const MARKETING_JOURNEY_BATCH = 500;

/**
 * A claimed customer is due again this long after, should the run that
 * claimed them die before saving where they are.
 */
export const MARKETING_JOURNEY_LEASE_MINUTES = 10;

/** The handoff reason a Chuyển cho nhân viên step gives. */
export const MARKETING_HANDOFF_REASON = 'marketing_step';
