import { describe, expect, it } from "vitest";
import {
  toolRunSeconds,
  toolRunTitle,
  toolRunValueText,
} from "./tool-run-text";

describe("toolRunValueText", () => {
  it("shows an MCP text answer as its own text, line breaks kept", () => {
    expect(
      toolRunValueText([{ type: "text", text: "### Kênh\\nBước 1" }]),
    ).toBe("### Kênh\\nBước 1");
    expect(
      toolRunValueText([
        { type: "text", text: "a\nb" },
        { type: "text", text: "c" },
      ]),
    ).toBe("a\nb\n\nc");
  });

  it("indents anything else as JSON", () => {
    expect(toolRunValueText({ code: "DH-1" })).toBe('{\n  "code": "DH-1"\n}');
  });

  it("keeps plain text as it is", () => {
    expect(toolRunValueText("HTTP 500")).toBe("HTTP 500");
  });
});

describe("toolRunSeconds", () => {
  it("writes seconds the reader's way", () => {
    expect(toolRunSeconds(2464, "vi")).toBe("2,46");
    expect(toolRunSeconds(30000, "en")).toBe("30");
  });
});

describe("toolRunTitle", () => {
  it("names the tool and the MCP action it ran", () => {
    expect(toolRunTitle("Context7", "query-docs")).toBe(
      "Context7 · query-docs",
    );
  });

  it("names an HTTP tool once, its action being itself", () => {
    expect(toolRunTitle("tra_cuu_don_hang", "tra_cuu_don_hang")).toBe(
      "tra_cuu_don_hang",
    );
  });

  it("falls back to the action when the tool is gone", () => {
    expect(toolRunTitle(undefined, "query-docs")).toBe("query-docs");
  });
});
