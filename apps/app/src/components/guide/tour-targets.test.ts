import { afterEach, describe, expect, it } from "vitest";

import { findLink, findStepTarget } from "./tour-targets";

// jsdom lays nothing out: give the links that are "on screen" a width.
const link = (container: string, href: string, shown = true) => {
  document.body.insertAdjacentHTML(
    "beforeend",
    `<${container}><a href="${href}">x</a></${container}>`,
  );
  const a = document.body.lastElementChild!.querySelector("a")!;
  a.getBoundingClientRect = () => ({ width: shown ? 120 : 0 }) as DOMRect;
  return a;
};

describe("tour targets", () => {
  afterEach(() => document.body.replaceChildren());

  it("finds a page's sidebar link, but not a folded one", () => {
    const tools = link("aside", "/lumi/tools");
    expect(findLink("tools")).toBe(tools);

    tools.parentElement!.setAttribute("inert", "");
    expect(findLink("tools")).toBeUndefined();
  });

  it("finds a phone tab", () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      `<nav data-tab-bar><a href="/lumi/conversations">x</a></nav>`,
    );
    const tab = document.querySelector("a")!;
    tab.getBoundingClientRect = () => ({ width: 80 }) as DOMRect;

    expect(findLink("conversations")).toBe(tab);
  });

  it("points at Agent while its sub-pages are folded away", () => {
    link("aside", "/lumi/knowledge-base", false);
    const agent = link("aside", "/lumi/chatbot");

    expect(findStepTarget("knowledge-base")).toBe(agent);
  });

  it("points at the Thêm tab on a phone", () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      `<nav data-tab-bar><a href="/lumi/more">x</a></nav>`,
    );
    const more = document.querySelector("a")!;
    more.getBoundingClientRect = () => ({ width: 80 }) as DOMRect;

    expect(findStepTarget("tools")).toBe(more);
  });
});
