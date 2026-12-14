import assert from "node:assert/strict";
import { test } from "node:test";

import { changelogReminder } from "./changelog-reminder.mjs";

const ENTRY = "apps/app/src/components/changelog/entries/2026-12-14-pr-900.md";

test("reminds a feat branch that changes the app without an entry", () => {
  assert.match(
    changelogReminder(
      ["feat(app): bulk tag customers"],
      ["apps/app/src/routes/customers/list.tsx"],
    ),
    /changelog-entry/,
  );
});

test("stays quiet when the branch adds an entry", () => {
  assert.equal(
    changelogReminder(
      ["feat(app): bulk tag customers"],
      ["apps/app/src/routes/customers/list.tsx", ENTRY],
    ),
    null,
  );
});

test("reminds a fix branch too", () => {
  assert.ok(
    changelogReminder(
      ["fix(app): wrong order total"],
      ["apps/app/src/routes/customers/list.tsx"],
    ),
  );
});

test("stays quiet without a feat or fix commit", () => {
  assert.equal(
    changelogReminder(
      ["chore(app): bump deps"],
      ["apps/app/src/routes/customers/list.tsx"],
    ),
    null,
  );
});

test("stays quiet when only tests, docs or tooling change", () => {
  assert.equal(
    changelogReminder(
      ["feat(api): new script"],
      ["apps/app/src/routes/a.test.tsx", "docs/adr/0027.md", "scripts/x.mjs"],
    ),
    null,
  );
});

test("counts user-facing changes in the API and AI too", () => {
  assert.ok(
    changelogReminder(
      ["feat(ai): reply in Thai"],
      ["apps/ai/src/agent/prompt.py"],
    ),
  );
});
