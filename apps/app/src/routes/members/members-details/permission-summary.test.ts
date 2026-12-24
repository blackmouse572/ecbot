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
      knowledge([
        { subject: "KNOWLEDGE_BASE", action: ["read"] },
        { subject: "RAG", action: ["read"] },
      ])?.level,
    ).toBe("view");
  });

  // The old form set the two apart; manage on one must not lift the area.
  it("reads an old role that set the knowledge parts apart as custom", () => {
    const knowledge = (permissions: object[]) =>
      summarizePermissions(permissions as never).find(
        (a) => a.key === "knowledge",
      );

    expect(
      knowledge([
        { subject: "KNOWLEDGE_BASE", action: ["read"] },
        { subject: "RAG", action: ["manage"] },
      ]),
    ).toMatchObject({ level: "custom", actions: ["read", "manage"] });
    expect(
      knowledge([{ subject: "KNOWLEDGE_BASE", action: ["read"] }])?.level,
    ).toBe("custom");
    expect(knowledge([{ subject: "RAG", action: ["manage"] }])?.level).toBe(
      "custom",
    );
  });
});
