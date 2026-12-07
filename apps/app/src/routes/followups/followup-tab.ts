import { FOLLOWUP_TABS } from "./constants";

/** The tab a `?tab=` value names, the first tab when it names none. */
export const followupTab = (key: string | null) =>
  FOLLOWUP_TABS.find((tab) => tab.key === key) ?? FOLLOWUP_TABS[0];
