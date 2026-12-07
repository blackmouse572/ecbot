import { describe, expect, it } from "vitest";
import { embedSnippet } from "./embed-snippet";

describe("embedSnippet", () => {
  it("puts one attribute on each line, so the code reads at a glance", () => {
    expect(embedSnippet("wk_1")).toBe(
      [
        "<script",
        `  src="${window.location.origin}/widget.js"`,
        '  data-widget-key="wk_1"',
        '  data-color="#0f766e"',
        '  data-label="Chat"',
        '  data-theme="light"',
        "  async",
        "></script>",
      ].join("\n"),
    );
  });
});
