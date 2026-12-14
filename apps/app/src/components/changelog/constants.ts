import { ROUTES } from "@/routes/constants";
import type { ChangelogEntry } from "./types";

/**
 * What's new, newest first. A PR that ships something shop owners should
 * hear about adds its entry here and its text to both translation files.
 */
export const CHANGELOG: ChangelogEntry[] = [
  {
    id: "needs-attention",
    date: "2026-12-14",
    kind: "new",
    route: ROUTES.Dashboard,
  },
  { id: "read-receipts", date: "2026-12-11", kind: "new" },
  {
    id: "price-ask-followup",
    date: "2026-12-10",
    kind: "new",
    route: ROUTES.Chatbot,
  },
];

/** Per user: the date of the newest entry they have seen. */
export const CHANGELOG_STORAGE_PREFIX = "ecbot.changelog.seen";
