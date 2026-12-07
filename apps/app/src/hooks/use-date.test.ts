import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDate } from "./use-date";

describe("useDate", () => {
  // Detail pages passed an unset `updatedAt` straight in and showed
  // "1 thg 1, 1970". No date reads as a dash, like the table cells.
  it.each([null, undefined, 0, new Date(0), "nonsense"])(
    "shows a dash for %s",
    (value) => {
      const { result } = renderHook(() => useDate());

      expect(result.current.getFullDate(value)).toBe("-");
    },
  );

  it("formats a real date", () => {
    const { result } = renderHook(() => useDate());

    expect(result.current.getFullDate(new Date(2026, 11, 6))).toMatch(/2026/);
  });
});
