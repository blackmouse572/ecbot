import { describe, expect, it } from "vitest";
import {
  findUnlocalizedDocsLinks,
  isDocsPagePath,
  localizeDocsHref,
  localizeDocsLinks,
} from "../lib/docs-path.mjs";

describe("isDocsPagePath", () => {
  it("matches docs pages without a locale", () => {
    expect(isDocsPagePath("/docs")).toBe(true);
    expect(isDocsPagePath("/docs/")).toBe(true);
    expect(isDocsPagePath("/docs/agents/knowledge-base")).toBe(true);
    expect(isDocsPagePath("/docs/dev/v1.2/migrate")).toBe(true);
  });

  it("skips files, localized pages and other paths", () => {
    expect(isDocsPagePath("/docs/llms.txt")).toBe(false);
    expect(isDocsPagePath("/docs/md/en/index.md")).toBe(false);
    expect(isDocsPagePath("/en/docs/tools")).toBe(false);
    expect(isDocsPagePath("/docsx")).toBe(false);
    expect(isDocsPagePath("/blog/x")).toBe(false);
  });
});

describe("localizeDocsHref", () => {
  it("adds the locale and keeps the hash and query", () => {
    expect(localizeDocsHref("/docs/customers#tags", "vi")).toBe(
      "/vi/docs/customers#tags",
    );
    expect(localizeDocsHref("/docs/?a=1", "en")).toBe("/en/docs?a=1");
    expect(localizeDocsHref("/docs/dev/v1.2/migrate", "en")).toBe(
      "/en/docs/dev/v1.2/migrate",
    );
  });

  it("leaves everything else alone", () => {
    for (const href of [
      "/docs/llms.txt",
      "/vi/docs/x",
      "https://x.dev/docs/a",
      "#faq",
    ]) {
      expect(localizeDocsHref(href, "vi")).toBe(href);
    }
  });
});

describe("localizeDocsLinks", () => {
  it("puts the page's locale on docs page links, so they don't redirect", () => {
    expect(
      localizeDocsLinks(
        "[KB](/docs/agents/knowledge-base), [hub](/docs), [tags](/docs/customers#tags)",
        "vi",
      ),
    ).toBe(
      "[KB](/vi/docs/agents/knowledge-base), [hub](/vi/docs), [tags](/vi/docs/customers#tags)",
    );
  });

  it("leaves files, other paths and already-localized links alone", () => {
    const md =
      "[md](/docs/md/en/index.md) [llms](/docs/llms.txt) [blog](/blog/x) [en](/en/docs/tools) [docsx](/docsx)";
    expect(localizeDocsLinks(md, "en")).toBe(md);
  });
});

describe("findUnlocalizedDocsLinks", () => {
  const site = "https://ecbot.dev";

  it("finds absolute docs page links without a locale", () => {
    const text = `[a](${site}/docs/agents) <${site}/docs/dev/v1.2/migrate#x> ${site}/docs`;
    expect(findUnlocalizedDocsLinks(text, site)).toEqual([
      `${site}/docs/agents`,
      `${site}/docs/dev/v1.2/migrate#x`,
      `${site}/docs`,
    ]);
  });

  it("ignores localized pages and files", () => {
    const text = `[a](${site}/vi/docs/agents) ${site}/docs/llms-full.txt [m](${site}/docs/md/en/index.md)`;
    expect(findUnlocalizedDocsLinks(text, site)).toEqual([]);
  });

  it("treats the site URL as text, not a pattern", () => {
    const odd = "http://localhost:3000?x";
    expect(findUnlocalizedDocsLinks(`${odd}/docs/agents`, odd)).toEqual([
      `${odd}/docs/agents`,
    ]);
    expect(
      findUnlocalizedDocsLinks("http://localhost:3000x/docs/agents", odd),
    ).toEqual([]);
  });
});
