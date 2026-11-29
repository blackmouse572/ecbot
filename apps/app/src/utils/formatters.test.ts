import { describe, expect, it } from "vitest";

import {
  formatCountdown,
  formatDayTime,
  formatRelativeTime,
} from "./formatters";

const now = Date.parse("2026-10-11T12:00:00.000Z");

describe("formatRelativeTime", () => {
  it("says now for something that just happened", () => {
    expect(formatRelativeTime("2026-10-11T11:59:40.000Z", "en", now)).toBe(
      "now",
    );
  });

  it("uses the largest whole unit", () => {
    expect(formatRelativeTime("2026-10-11T11:55:00.000Z", "en", now)).toBe(
      "5 minutes ago",
    );
    expect(formatRelativeTime("2026-10-11T09:00:00.000Z", "en", now)).toBe(
      "3 hours ago",
    );
    expect(formatRelativeTime("2026-10-10T12:00:00.000Z", "en", now)).toBe(
      "yesterday",
    );
  });

  it("speaks the user's language", () => {
    expect(formatRelativeTime("2026-10-11T11:55:00.000Z", "vi", now)).toBe(
      "5 phút trước",
    );
  });
});

describe("formatDayTime", () => {
  // Local times, so the day boundaries hold in any test time zone.
  const evening = new Date(2026, 10, 29, 18, 37).getTime();

  it("names today and tomorrow", () => {
    expect(
      formatDayTime(new Date(2026, 10, 29, 19, 6).toISOString(), "vi", evening),
    ).toBe("Hôm nay, 19:06");
    expect(
      formatDayTime(new Date(2026, 10, 30, 9, 0).toISOString(), "en", evening),
    ).toBe("Tomorrow, 09:00 AM");
  });

  it("gives the weekday and date further out", () => {
    expect(
      formatDayTime(new Date(2026, 11, 2, 9, 0).toISOString(), "vi", evening),
    ).toBe("Thứ Tư, 2/12, 09:00");
  });
});

describe("formatCountdown", () => {
  it("counts down to something later today", () => {
    expect(formatCountdown("2026-10-11T12:29:20.000Z", "en", now)).toBe(
      "in 29 minutes",
    );
  });

  it("leaves a day or more to the clock time", () => {
    expect(formatCountdown("2026-10-12T14:00:00.000Z", "en", now)).toBe(
      undefined,
    );
  });
});
