import { describe, expect, it } from "vitest";
import { enterpriseUserMenuItems } from "./enterprise.user-menu-items";

// Deliberately does NOT assert an empty array: in the enterprise tree the
// overlay is materialised and the glob matches.
describe("enterpriseUserMenuItems", () => {
  it("returns components whether or not the overlay is materialised", () => {
    const items = enterpriseUserMenuItems();
    expect(Array.isArray(items)).toBe(true);
    for (const item of items) {
      expect(["function", "object"]).toContain(typeof item);
    }
  });

  it("returns the same array reference on every call", () => {
    expect(enterpriseUserMenuItems()).toBe(enterpriseUserMenuItems());
  });
});
