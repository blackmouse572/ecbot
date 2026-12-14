import type { ChangelogEntry, ChangelogText } from "./types";

/**
 * Reads one changelog file: `date`, `kind` and an optional `route` in the
 * front matter, then a `## vi` and a `## en` section, each with a `### title`,
 * the body and, when there is a route, a `[link label]` line. No imports, so
 * the CI script that writes entries can run it with Node to check its output.
 */
export function parseEntry(id: string, source: string): ChangelogEntry {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(source.trim());
  if (!match) throw new Error(`${id}: missing front matter`);
  const [, head = "", rest = ""] = match;
  const meta = Object.fromEntries(
    head.split("\n").map((line) => {
      const at = line.indexOf(":");
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
    }),
  );
  const { date, kind, route } = meta;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error(`${id}: date must be YYYY-MM-DD`);
  if (kind !== "new" && kind !== "improved")
    throw new Error(`${id}: kind must be new or improved`);

  const sections = rest.split(/^## (vi|en)\s*$/m);
  const section = (lang: "vi" | "en") => {
    const at = sections.indexOf(lang);
    if (at < 0) throw new Error(`${id}: missing ## ${lang}`);
    return parseSection(id, lang, sections[at + 1] ?? "");
  };
  const text = { vi: section("vi"), en: section("en") };
  const entry: ChangelogEntry = { id, date, kind, text };
  if (route) entry.route = route;

  return entry;
}

function parseSection(
  id: string,
  lang: string,
  section: string,
): ChangelogText {
  const lines = section.trim().split("\n");
  const title = lines[0]?.match(/^### (.+)$/)?.[1]?.trim();
  if (!title) throw new Error(`${id}: ## ${lang} needs a ### title`);
  const last = lines
    .at(-1)
    ?.match(/^\[(.+)\]$/)?.[1]
    ?.trim();
  const body = lines
    .slice(1, last ? -1 : undefined)
    .join("\n")
    .trim();
  if (!body) throw new Error(`${id}: ## ${lang} needs a body`);

  const text: ChangelogText = { title, body };
  if (last) text.link = last;

  return text;
}
