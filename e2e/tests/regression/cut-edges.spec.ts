// e2e/tests/regression/cut-edges.spec.ts
// Walks the main pages of a new workspace on a desktop and a phone screen and
// fails on any border or ring that something cuts off (DESIGN.md §5, "Cut edges").
import { expect, test } from "../../fixtures/index";
import { createChatbot } from "../../fixtures/chatbot.fixture";
import type { Page } from "@playwright/test";
import { expectNoCutEdges } from "../../helpers/cut-edges";

const PAGES = [
  "dashboard",
  "conversations",
  "customers",
  "chatbot",
  "accounts",
  "knowledge-base",
  "tools",
  "skills",
  "followups",
  "marketing",
  "product-groups",
  "activities",
  "customer-tags",
  "settings/workspace",
  "settings/members",
  "settings/roles",
  "settings/client-credentials",
];

const SCREENS = [
  { name: "desktop", viewport: { width: 1440, height: 900 }, pages: PAGES },
  // Thêm is the phone's fifth tab; on a desktop it sends you home.
  {
    name: "phone",
    viewport: { width: 390, height: 844 },
    pages: [...PAGES, "more"],
  },
];

for (const screen of SCREENS) {
  test.describe(`Cut edges on a ${screen.name}`, () => {
    test.use({ viewport: screen.viewport, locale: "vi-VN" });

    test("no page cuts a border or ring", async ({ authedPage, api }) => {
      test.setTimeout(40_000 + screen.pages.length * 10_000);
      const { page, accessToken, workspaceId, workspaceSlug } = authedPage;
      // An agent, so its page (Chat thử and all) is on the walk too.
      const agentId = await createChatbot(api, accessToken, workspaceId);
      // No "Có gì mới" dialog on top. Vietnamese comes from the vi-VN locale.
      await page.addInitScript(() => {
        const getItem = Storage.prototype.getItem;
        Storage.prototype.getItem = function (key: string) {
          return key.startsWith("ecbot.changelog.seen")
            ? "2999-12-31"
            : getItem.call(this, key);
        };
      });

      for (const path of [...screen.pages, `chatbot/${agentId}`]) {
        await test.step(path, async () => {
          await page.goto(`/${workspaceSlug}/${path}`);
          await expectNoCutEdges(page);
          await expectRealPage(page, `/${workspaceSlug}/${path}`);
        });
      }
      await page.goto("/settings/profile");
      await expectNoCutEdges(page);
      await expectRealPage(page, "/settings/profile");
    });
  });
}

// A wrong path shows an error page or sends you to another page, and would
// pass unseen. Every error and not-found view carries data-page-error.
async function expectRealPage(page: Page, path: string) {
  const { pathname } = new URL(page.url());
  expect
    .soft(pathname.startsWith(path), `${path} opened ${pathname}`)
    .toBe(true);
  await expect
    .soft(page.locator("[data-page-error]"), `${path} shows an error page`)
    .toHaveCount(0);
}
