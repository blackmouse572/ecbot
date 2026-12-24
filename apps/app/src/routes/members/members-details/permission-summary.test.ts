import { describe, expect, it } from "vitest";
import { summarizePermissions } from "./permission-summary";

describe("summarizePermissions", () => {
  it("lists every area in order, with its level", () => {
    const summary = summarizePermissions([
      { subject: "CONVERSATION", action: ["manage"] },
      { subject: "CUSTOMER", action: ["read"] },
      { subject: "ORDER", action: ["read", "create"] },
      { subject: "PLAN", action: ["read"] },
    ]);

    expect(summary.slice(0, 4).map((a) => [a.key, a.level])).toEqual([
      ["conversation", "full"],
      ["customer", "view"],
      ["order", "custom"],
      ["marketing", "none"],
    ]);
    expect(summary).toHaveLength(12);
  });

  it("reads Knowledge from the knowledge bases and their files together", () => {
    const knowledge = (permissions: object[]) =>
      summarizePermissions(permissions as never).find(
        (a) => a.key === "knowledge",
      );

    expect(
      knowledge([
        { subject: "KNOWLEDGE_BASE", action: ["manage"] },
        { subject: "RAG", action: ["manage"] },
      ])?.level,
    ).toBe("full");
    expect(
      knowledge([{ subject: "KNOWLEDGE_BASE", action: ["read"] }])?.level,
    ).toBe("view");
  });
});
