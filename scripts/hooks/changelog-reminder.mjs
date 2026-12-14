// Pre-push reminder: a `feat` or `fix` branch that changes what users see should add a
// "Có gì mới" entry (the changelog-entry skill). Only warns; never blocks a push,
// because most fixes and some features don't need one.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const ENTRIES = "apps/app/src/components/changelog/entries/";
const USER_FACING = /^apps\/(app|api|ai)\/src\//;
const NOT_USER_FACING =
  /(\.(test|spec|e2e-spec)\.[jt]sx?$|_test\.py$|\/test_[^/]+\.py$|\/migrations\/)/;

export function changelogReminder(subjects, files) {
  if (!subjects.some((s) => /^(feat|fix)(\(|!|:)/.test(s))) return null;
  if (files.some((f) => f.startsWith(ENTRIES))) return null;
  if (!files.some((f) => USER_FACING.test(f) && !NOT_USER_FACING.test(f)))
    return null;
  return [
    'Reminder: this feat/fix branch has no "Có gì mới" entry.',
    `If users will notice the change, add one in ${ENTRIES} (skill: changelog-entry).`,
    "If not, ignore this and say why in the PR.",
  ].join("\n");
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const base = git("merge-base", "HEAD", "origin/main")[0];
    const message = changelogReminder(
      git("log", "--format=%s", `${base}..HEAD`),
      git("diff", "--name-only", "--diff-filter=AM", base, "HEAD"),
    );
    if (message) console.warn(`\n${message}\n`);
  } catch {
    // No origin/main or a shallow clone: nothing to compare, stay quiet.
  }
}
