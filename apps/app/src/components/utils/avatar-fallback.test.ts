import { describe, expect, it } from "vitest";
import { getAvatarFallback } from "./avatar-fallback";

describe("getAvatarFallback", () => {
  it("takes the first letter of the first two words", () => {
    expect(getAvatarFallback("Ngô An", { upperCase: true })).toBe("NA");
  });

  it("skips emoji and symbols instead of splitting them", () => {
    expect(getAvatarFallback("🔥💄 Ẩn danh", { upperCase: true })).toBe("ẨD");
  });

  it("falls back when the name has no letters", () => {
    expect(getAvatarFallback("🔥 💄 !!")).toBe("?");
  });

  it("ignores repeated spaces", () => {
    expect(getAvatarFallback("  Hà   My ", { upperCase: true })).toBe("HM");
  });
});
