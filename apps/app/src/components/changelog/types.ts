/** Mới (a new feature), Cải tiến (a better one) or Đã sửa (a bug users hit). */
export type ChangelogKind = "new" | "improved" | "fixed";

export interface ChangelogText {
  title: string;
  body: string;
  /** Label of the link to `route`. */
  link?: string;
}

/** One product update, read from a markdown file in `entries/`. */
export interface ChangelogEntry {
  /** The file name without `.md`, e.g. `2026-12-14-pr-828`. */
  id: string;
  /** The day it shipped, `YYYY-MM-DD`. Newer than what a user saw means unread. */
  date: string;
  kind: ChangelogKind;
  /** Workspace page the entry links to, a `ROUTES` value such as `dashboard`. */
  route?: string;
  /** URL of the optional cover picture, `entries/<id>.webp|png|jpg`. */
  cover?: string;
  text: Record<"vi" | "en", ChangelogText>;
}
