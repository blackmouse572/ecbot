import { renderHook } from "@testing-library/react";
import type { i18n as I18n } from "i18next";
import { createElement, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestI18n } from "../../test/i18n";
import { useDate } from "./use-date";

// Local-time construction: `PP`/`PPp` format in the runner's timezone, so a
// UTC literal would shift the day in some zones and make assertions flaky.
const JULY_7 = new Date(2026, 6, 7, 10, 0, 0);

function renderUseDate(lng: string) {
  const i18n = createTestI18n("en");
  i18n.changeLanguage(lng);

  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(I18nextProvider, { i18n: i18n as I18n }, children);

  return renderHook(() => useDate(), { wrapper });
}

describe("useDate", () => {
  it("formats with the locale matching the active language", () => {
    const en = renderUseDate("en").result.current.getFullDate(JULY_7);
    const vi = renderUseDate("vi").result.current.getFullDate(JULY_7);

    expect(en).toBe("Jul 7, 2026");
    expect(vi).not.toBe(en);
  });

  it("includes the time only when asked", () => {
    const { result } = renderUseDate("en");

    const dateOnly = result.current.getFullDate(JULY_7);
    const withTime = result.current.getFullDate({
      date: JULY_7,
      includeTime: true,
    });

    expect(withTime).not.toBe(dateOnly);
    expect(withTime).toContain(dateOnly);
  });

  // A table's date with its time reads "20:30", never "20:30:15".
  it("leaves the seconds out of the time", () => {
    const { result } = renderUseDate("vi");

    const withTime = result.current.getFullDate({
      date: new Date(2026, 6, 7, 20, 30, 15),
      includeTime: true,
    });

    expect(withTime).toContain("20:30");
    expect(withTime).not.toContain(":15");
  });

  it("falls back to the app language's platform format for an unmapped language", () => {
    // A consumer app may ship a language @repo/ui has no date-fns locale for.
    // That must degrade, not throw, and still read in that language rather
    // than the runtime's.
    const { result } = renderUseDate("fr");

    expect(result.current.getFullDate(JULY_7)).toBe(
      JULY_7.toLocaleDateString("fr"),
    );
    expect(
      result.current.getFullDate({ date: JULY_7, includeTime: true }),
    ).toBe(JULY_7.toLocaleString("fr"));
  });

  // Detail pages passed an unset `updatedAt` straight in and showed
  // "Jan 1, 1970". No date reads as a dash, like the table cells.
  it.each([null, undefined, 0, new Date(0), "nonsense"])(
    "shows a dash for %s",
    (value) => {
      const { result } = renderUseDate("en");

      expect(result.current.getFullDate(value)).toBe("-");
    },
  );

  it("switches from a relative to an absolute date past maxTime", () => {
    const { result } = renderUseDate("en");

    const recent = new Date(Date.now() - 60 * 1000);
    const old = new Date(Date.now() - 48 * 60 * 60 * 1000);

    expect(result.current.getRelativeDateOrFullDate(recent)).toContain(
      "minute",
    );
    expect(result.current.getRelativeDateOrFullDate(old)).toBe(
      result.current.getFullDate(old),
    );
  });

  // A list's "when": short, and the same in every app (Monday 7 Dec 2026).
  describe("getShortDate", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 7, 15, 0));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      [new Date(2026, 11, 7, 13, 42), "13:42"],
      [new Date(2026, 11, 6, 21, 18), "Yesterday 21:18"],
      [new Date(2026, 11, 1, 9, 30), "Tue 09:30"],
      [new Date(2026, 10, 28, 8, 0), "28 Nov"],
      [new Date(2025, 9, 2, 8, 0), "2 Oct 2025"],
      // Ahead, for reminders: tomorrow, then the weekday, then the day.
      [new Date(2026, 11, 8, 9, 0), "Tomorrow 09:00"],
      [new Date(2026, 11, 10, 14, 0), "Thu 14:00"],
      [new Date(2026, 11, 20, 8, 0), "20 Dec"],
    ])("shows %s as %s", (date, expected) => {
      const { result } = renderUseDate("en");

      expect(result.current.getShortDate(date)).toBe(expected);
    });

    it("shows a dash for no date", () => {
      const { result } = renderUseDate("en");

      expect(result.current.getShortDate(null)).toBe("-");
    });

    // Inside a sentence the day word follows the time; Vietnamese writes the
    // weekday lower case there ("từ 09:30 thứ 3").
    it("puts the day after the time inside a sentence", () => {
      const en = renderUseDate("en").result.current;
      const vi = renderUseDate("vi").result.current;

      expect(
        en.getShortDate(new Date(2026, 11, 6, 20, 30), { inSentence: true }),
      ).toBe("yesterday at 20:30");
      expect(
        vi.getShortDate(new Date(2026, 11, 1, 9, 30), { inSentence: true }),
      ).toBe("09:30 thứ 3");
    });
  });

  describe("getDay", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 7, 15, 0));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      [new Date(2026, 11, 7, 8, 0), "today"],
      [new Date(2026, 11, 6, 21, 18), "yesterday"],
      [new Date(2026, 11, 8, 9, 0), "tomorrow"],
      [new Date(2026, 11, 14, 9, 0), "14 Dec"],
      [new Date(2025, 9, 2, 8, 0), "2 Oct 2025"],
    ])("shows %s as %s", (date, expected) => {
      const { result } = renderUseDate("en");

      expect(result.current.getDay(date)).toBe(expected);
    });
  });
});
