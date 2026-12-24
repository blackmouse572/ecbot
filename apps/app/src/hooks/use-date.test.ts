import { renderHook } from "@testing-library/react";
import "@/i18n";
import i18n from "@/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

  // Alert and detail times read "20:30", never "20:30:00".
  it("leaves the seconds out of a date with its time", () => {
    void i18n.changeLanguage("vi");
    const { result } = renderHook(() => useDate());

    const text = result.current.getFullDate({
      date: new Date(2026, 11, 7, 20, 30, 15),
      includeTime: true,
    });

    expect(text).toContain("20:30");
    expect(text).not.toContain(":15");
  });

  it("formats a real date", () => {
    const { result } = renderHook(() => useDate());

    expect(result.current.getFullDate(new Date(2026, 11, 6))).toMatch(/2026/);
  });

  describe("getShortDate", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 7, 15, 0));
      void i18n.changeLanguage("vi");
    });
    afterEach(() => {
      vi.useRealTimers();
      void i18n.changeLanguage("en");
    });

    it.each([
      [new Date(2026, 11, 7, 13, 42), "13:42"],
      [new Date(2026, 11, 6, 21, 18), "Hôm qua 21:18"],
      [new Date(2026, 11, 1, 9, 30), "Thứ 3 09:30"],
      [new Date(2026, 10, 28, 8, 0), "28 thg 11"],
      [new Date(2025, 9, 2, 8, 0), "2 thg 10 2025"],
      // Ahead, for reminders: tomorrow, then the weekday, then the day.
      [new Date(2026, 11, 7, 19, 6), "19:06"],
      [new Date(2026, 11, 8, 9, 0), "Mai 09:00"],
      [new Date(2026, 11, 10, 14, 0), "Thứ 5 14:00"],
      [new Date(2026, 11, 20, 8, 0), "20 thg 12"],
    ])("shows %s as %s", (date, expected) => {
      const { result } = renderHook(() => useDate());

      expect(result.current.getShortDate(date)).toBe(expected);
    });

    it("shows a dash for no date", () => {
      const { result } = renderHook(() => useDate());

      expect(result.current.getShortDate(null)).toBe("-");
    });

    // Inside a sentence ("Gửi lỗi từ …") the day word follows the time and
    // starts lower case.
    it.each([
      [new Date(2026, 11, 6, 20, 30), "20:30 hôm qua"],
      [new Date(2026, 11, 8, 9, 0), "09:00 mai"],
      [new Date(2026, 11, 1, 9, 30), "09:30 thứ 3"],
      [new Date(2026, 11, 7, 13, 42), "13:42"],
    ])("shows %s inside a sentence as %s", (date, expected) => {
      const { result } = renderHook(() => useDate());

      expect(result.current.getShortDate(date, { inSentence: true })).toBe(
        expected,
      );
    });
  });

  // "Lời mời · gửi hôm qua, hết hạn 28 thg 12": a day with no time, mid-sentence.
  describe("getDay", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 7, 15, 0));
      void i18n.changeLanguage("vi");
    });
    afterEach(() => {
      vi.useRealTimers();
      void i18n.changeLanguage("en");
    });

    it.each([
      [new Date(2026, 11, 7, 8, 0), "hôm nay"],
      [new Date(2026, 11, 6, 21, 18), "hôm qua"],
      [new Date(2026, 11, 8, 9, 0), "ngày mai"],
      [new Date(2026, 11, 14, 9, 0), "14 thg 12"],
      [new Date(2025, 9, 2, 8, 0), "2 thg 10 2025"],
    ])("shows %s as %s", (date, expected) => {
      const { result } = renderHook(() => useDate());

      expect(result.current.getDay(date)).toBe(expected);
    });
  });
});
