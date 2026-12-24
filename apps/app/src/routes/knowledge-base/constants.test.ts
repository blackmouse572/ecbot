import "@/i18n";
import { describe, expect, it } from "vitest";
import { KB_STATUS_CONFIG } from "./constants";

describe("KB_STATUS_CONFIG", () => {
  // Review on #917 and #923: the status filters list every status, so two
  // with the same words read as one choice twice.
  it("gives every status its own words", () => {
    const labels = Object.values(KB_STATUS_CONFIG).map(({ label }) => label);

    expect(new Set(labels).size).toBe(labels.length);
  });
});
