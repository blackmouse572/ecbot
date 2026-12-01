/** Import states the detail page keeps polling, and how often. */
export const ACTIVE_IMPORT: ReadonlySet<string> = new Set([
  "WAITING_AGENT",
  "RUNNING",
  "PAUSED",
]);

export const IMPORT_POLL_MS = 10_000;
