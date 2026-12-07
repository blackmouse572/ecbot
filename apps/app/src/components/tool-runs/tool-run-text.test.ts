import { describe, expect, it } from "vitest";
import {
  toolRunSeconds,
  toolRunTitle,
  toolRunValueCode,
} from "./tool-run-text";

describe("toolRunValueCode", () => {
  it("shows an MCP text answer as its own text, line breaks kept", () => {
    expect(
      toolRunValueCode([
        { type: "text", text: "a\nb" },
        { type: "text", text: "c" },
      ]),
    ).toEqual({ code: "a\nb\n\nc", lang: "plaintext" });
  });

  it("formats an MCP answer that is JSON text as JSON", () => {
    expect(
      toolRunValueCode([{ type: "text", text: '{"code":"DH-1"}' }]),
    ).toEqual({ code: '{\n  "code": "DH-1"\n}', lang: "json" });
  });

  it("indents anything else as JSON", () => {
    expect(toolRunValueCode({ code: "DH-1" })).toEqual({
      code: '{\n  "code": "DH-1"\n}',
      lang: "json",
    });
  });

  it("keeps plain text as it is", () => {
    expect(toolRunValueCode("HTTP 500")).toEqual({
      code: "HTTP 500",
      lang: "plaintext",
    });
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
