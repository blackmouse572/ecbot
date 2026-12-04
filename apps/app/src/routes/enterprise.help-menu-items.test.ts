import { describe, expect, it } from "vitest";
import { enterpriseHelpMenuItems } from "./enterprise.help-menu-items";

// Deliberately does NOT assert an empty array: in the enterprise tree the
// overlay is materialised and the glob matches.
describe("enterpriseHelpMenuItems", () => {
  it("returns components whether or not the overlay is materialised", () => {
    const items = enterpriseHelpMenuItems();
    expect(Array.isArray(items)).toBe(true);
    for (const item of items) {
      expect(["function", "object"]).toContain(typeof item);
    }
  });

  it("returns the same array reference on every call", () => {
    expect(enterpriseHelpMenuItems()).toBe(enterpriseHelpMenuItems());
  });
});
