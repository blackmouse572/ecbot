// Followup management constants

export const FOLLOWUP_CONSTANTS = {
  PAGE_SIZE: 20,
};

/** The page's tabs and the statuses each one lists. FAILED sits with the
 * upcoming ones: Cloud Tasks retries it, so it can still go out. */
export const FOLLOWUP_TABS = [
  { key: "upcoming", status: "SCHEDULED,FAILED" },
  { key: "sent", status: "COMPLETED" },
  { key: "cancelled", status: "CANCELLED,SKIPPED" },
] as const;

export const FOLLOWUP_TAB_PARAM = "tab";
