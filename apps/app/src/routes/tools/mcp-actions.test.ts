import { describe, expect, it } from "vitest";
import { readMcpActions } from "./mcp-actions";

describe("readMcpActions", () => {
  it("keeps only what can be drawn", () => {
    expect(
      readMcpActions([
        null,
        { name: 42 },
        { name: "   " },
        { name: "a", description: { en: "not text" } },
        { name: "a", description: "a second one with the same name" },
        { name: "b", description: "ok", destructive: true },
      ]),
    ).toEqual([
      { name: "a", destructive: false },
      { name: "b", description: "ok", destructive: true },
    ]);
  });

  it("reads anything that is not a list as no actions", () => {
    expect(readMcpActions(undefined)).toEqual([]);
    expect(readMcpActions({ name: "a" })).toEqual([]);
  });
});
