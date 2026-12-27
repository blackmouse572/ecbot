/** system_settings key for "anyone can create an account". No row: open. */
export const INSTANCE_SIGN_UP_OPEN_KEY = 'SIGN_UP_OPEN';

/** Country of the first admin; they can change it on their profile. */
export const INSTANCE_SETUP_COUNTRY = 'VN';

/** Serialises concurrent first-run setups (pg_advisory_xact_lock key). */
export const INSTANCE_SETUP_LOCK = 'instance-setup';
