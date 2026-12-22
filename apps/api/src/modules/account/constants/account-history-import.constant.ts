/**
 * An import that has not written progress for this long no longer holds the
 * workspace's slot, so a lost task chain cannot block the others for good.
 * Longer than a rate-limit pause.
 */
export const ACCOUNT_HISTORY_IMPORT_SLOT_STALE_MS = 60 * 60 * 1000;
