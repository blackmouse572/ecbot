import { describe, expect, it } from "vitest";
import { ORDER_CODE_PREFIX, codeWith } from "./order-code";

describe("codeWith", () => {
  it("keeps the counter under a new prefix", () => {
    expect(codeWith("lumi", "DH-0042")).toBe("LUMI-0042");
  });
});

describe("ORDER_CODE_PREFIX", () => {
  it("takes 1 to 8 plain letters or digits", () => {
    expect(ORDER_CODE_PREFIX.test("SPA24")).toBe(true);
    expect(ORDER_CODE_PREFIX.test("")).toBe(false);
    expect(ORDER_CODE_PREFIX.test("ĐƠN")).toBe(false);
    expect(ORDER_CODE_PREFIX.test("ABCDEFGHI")).toBe(false);
  });
});
