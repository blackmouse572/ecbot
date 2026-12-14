import { parseEntry } from "./parse-entry";

const files = import.meta.glob<string>("./entries/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Optional cover pictures, named like their entry: `<id>.webp`. */
const covers = import.meta.glob<string>("./entries/*.{webp,png,jpg}", {
  query: "?url",
  import: "default",
  eager: true,
});
const coverOf = Object.fromEntries(
  Object.entries(covers).map(([path, url]) => [
    path.replace(/^.*\/(.+)\.\w+$/, "$1"),
    url,
  ]),
);

/**
 * What's new, newest first: one markdown file per update in `entries/`.
 * Agents add the file in the feature's PR (skill: changelog-entry).
 */
export const CHANGELOG = Object.entries(files)
  .map(([path, source]) => {
    const id = path.replace(/^.*\/(.+)\.md$/, "$1");
    const entry = parseEntry(id, source);
    if (coverOf[id]) entry.cover = coverOf[id];
    return entry;
  })
  .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));

/** Per user: the date of the newest entry they have seen. */
export const CHANGELOG_STORAGE_PREFIX = "ecbot.changelog.seen";
