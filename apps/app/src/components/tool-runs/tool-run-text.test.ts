import { describe, expect, it } from "vitest";
import { toolRunSeconds, toolRunValueText } from "./tool-run-text";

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
