import { parseEntry } from "./parse-entry";

const files = import.meta.glob<string>("./entries/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/**
 * What's new, newest first: one markdown file per update in `entries/`.
 * The Changelog workflow writes the file into each user-facing feat PR.
 */
export const CHANGELOG = Object.entries(files)
  .map(([path, source]) =>
    parseEntry(path.replace(/^.*\/(.+)\.md$/, "$1"), source),
  )
  .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

/** Per user: the date of the newest entry they have seen. */
export const CHANGELOG_STORAGE_PREFIX = "ecbot.changelog.seen";
