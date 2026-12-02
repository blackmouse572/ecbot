import { describe, expect, it } from "vitest";
import { summarizePermissions } from "./permission-summary";

describe("summarizePermissions", () => {
  it("lists only the areas the role reaches, with their level", () => {
    const summary = summarizePermissions([
      { subject: "CONVERSATION", action: ["manage"] },
      { subject: "CUSTOMER", action: ["read"] },
      { subject: "ORDER", action: ["read", "create"] },
      { subject: "PLAN", action: ["read"] },
    ]);

    expect(summary.map((a) => [a.subject, a.level])).toEqual([
      ["CONVERSATION", "full"],
      ["CUSTOMER", "view"],
      ["ORDER", "custom"],
    ]);
  });
});
