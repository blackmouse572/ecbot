/** Mới (a new feature) or Cải tiến (a change to one the shop already has). */
export type ChangelogKind = "new" | "improved";

/**
 * One product update. Its text lives in the translations under
 * `changelog.entries.<id>` (`title`, `body`, and `link` when there is a link).
 */
export interface ChangelogEntry {
  id: string;
  /** The day it shipped, `YYYY-MM-DD`. Newer than what a user saw means unread. */
  date: string;
  kind: ChangelogKind;
  /** Workspace page the entry links to, e.g. `ROUTES.Dashboard`. */
  route?: string;
}
