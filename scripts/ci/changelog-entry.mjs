#!/usr/bin/env node
// Writes the "Có gì mới" entry for a feat PR: reads the PR's title, body and
// diff, asks an AI model for a vi + en markdown entry and saves it to
// apps/app/src/components/changelog/entries/<date>-pr-<n>.md. Run by
// .github/workflows/changelog.yml; run by hand with the same env to try it.
//
// Env: PR_NUMBER, GITHUB_REPOSITORY, GH_TOKEN (gh CLI), DEEPSEEK_API_KEY.
// Optional: DEEPSEEK_BASE_URL, CHANGELOG_MODEL, GITHUB_OUTPUT.
// Prints and sets the `result` output (written, skip or exists) and, when
// written, the `path` output.
//
// Node 22 runs it with --experimental-strip-types, so it checks the model's
// file with the app's own parser.
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { parseEntry } from "../../apps/app/src/components/changelog/parse-entry.ts";

const ENTRIES = "apps/app/src/components/changelog/entries";
const MAX_DIFF = 40_000;
const NOT_LINKABLE = new Set(
  "login signup verify-email forgot-password reset-password impersonate onboard join create group workspace knowledge-gaps profile preferences change-password sessions".split(
    " ",
  ),
);
const { PR_NUMBER, GITHUB_REPOSITORY: repo, DEEPSEEK_API_KEY } = process.env;
const baseUrl = process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com";
const model = process.env.CHANGELOG_MODEL ?? "deepseek-flash";

const gh = (path) =>
  JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8" }));

const output = (values) => {
  for (const [key, value] of Object.entries(values)) {
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`);
  }
};

// "skip": the model says no shop owner would notice; the workflow labels the
// PR `no-changelog` so it doesn't ask again. "exists": nothing to do.
const finish = (result, reason) => {
  console.log(`${result} ${reason}`);
  output({ result });
  process.exit(0);
};

const pr = gh(`repos/${repo}/pulls/${PR_NUMBER}`);
const files = [1, 2, 3].flatMap((page) =>
  gh(`repos/${repo}/pulls/${PR_NUMBER}/files?per_page=100&page=${page}`),
);
if (files.some((file) => file.filename.startsWith(`${ENTRIES}/`)))
  finish("exists", "the PR already has an entry");

// Translations first: they hold the words the shop owner will see.
const rank = (name) =>
  /i18n\/translations\/(vi|en)\.json$/.test(name)
    ? 0
    : name.startsWith("apps/app/")
      ? 1
      : name.startsWith("apps/api/")
        ? 2
        : 3;
let diff = "";
for (const file of [...files].sort(
  (a, b) => rank(a.filename) - rank(b.filename),
)) {
  if (!file.patch || /\.(test|spec)\.|migrations\//.test(file.filename))
    continue;
  diff += `\n--- ${file.filename}\n${file.patch}\n`;
  if (diff.length > MAX_DIFF) break;
}
diff = diff.slice(0, MAX_DIFF);

const routes = [
  ...readFileSync("apps/app/src/routes/constants.ts", "utf8").matchAll(
    /^\s+\w+: "([\w-]+)",$/gm,
  ),
]
  .map((match) => match[1])
  // Sign-in pages, flows and nested paths are no place to link an update to.
  .filter((route) => !NOT_LINKABLE.has(route));
const example = readFileSync(`${ENTRIES}/2026-12-14-pr-828.md`, "utf8");
const today = new Date().toISOString().slice(0, 10);
const path = `${ENTRIES}/${today}-pr-${pr.number}.md`;
if (existsSync(path)) finish("exists", path);

const system = `You write the "What's new" (Có gì mới) entries that Ecbot shows its users: owners of small Vietnamese shops who use Ecbot's AI agents to answer customers on Messenger, Instagram, Zalo and other channels. They are not technical.

Given a pull request, decide if a shop owner would notice or use the change. If not (refactors, tests, CI, admin-only or developer-only changes, internal fixes), answer exactly: SKIP

Otherwise answer with ONE markdown file and nothing else, no code fence, in exactly this shape:

${example}
Rules:
- date: ${today}. kind: "new" for a new feature, "improved" for a change to an existing one.
- route: only if one page shows the change, and only one of: ${routes.join(", ")}. Leave the line out otherwise, and then leave out both [link] lines too. With a route, end each language section with a [link label] line such as [Mở Tổng quan] / [Open Overview].
- Title: under 60 characters, says what the owner can now do. Body: one or two plain sentences on what it does for their shop and where to find it, under 220 characters. Use the button and page names from the translations in the diff.
- Vietnamese copy says "Agent", never "trợ lý" or "chatbot". English copy says "agent", never "chatbot" or "assistant".
- Never use an em dash. Use commas, colons, periods or parentheses.
- No marketing words, no exclamation marks, no emoji, no PR numbers or code names.`;

const user = `PR #${pr.number}: ${pr.title}\n\n${pr.body ?? ""}\n\nDiff (cut to ${MAX_DIFF} characters):\n${diff}`;

const check = (source) => {
  const entry = parseEntry(`pr-${pr.number}`, source);
  const all = JSON.stringify(entry.text);
  if (all.includes("—")) throw new Error("uses an em dash");
  if (
    /\b(chatbot|trợ lý)/i.test(`${entry.text.vi.title} ${entry.text.vi.body}`)
  )
    throw new Error('vi copy says "trợ lý" or "chatbot"; say "Agent"');
  if (entry.route && !routes.includes(entry.route))
    throw new Error(`route ${entry.route} is not one of the allowed routes`);
  if (entry.route && !(entry.text.vi.link && entry.text.en.link))
    throw new Error("a route needs a [link label] line in both languages");
  return entry;
};

const ask = async (messages) => {
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${DEEPSEEK_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.3,
      max_tokens: 1200,
      thinking: { type: "disabled" },
      stream: false,
    }),
  });
  if (!response.ok)
    throw new Error(
      `model call failed: ${response.status} ${await response.text()}`,
    );
  const data = await response.json();
  return data.choices[0].message.content
    .trim()
    .replace(/^```\w*\n|\n```$/g, "");
};

const messages = [
  { role: "system", content: system },
  { role: "user", content: user },
];
let lastError;
for (let attempt = 0; attempt < 2; attempt++) {
  const answer = await ask(messages);
  if (answer === "SKIP")
    finish("skip", "not something a shop owner would notice");
  try {
    check(answer);
    writeFileSync(path, `${answer}\n`);
    console.log(`written ${path}`);
    output({ result: "written", path });
    process.exit(0);
  } catch (error) {
    lastError = error;
    messages.push(
      { role: "assistant", content: answer },
      {
        role: "user",
        content: `That file is wrong: ${error.message}. Answer again with the whole corrected file.`,
      },
    );
  }
}
throw lastError;
