import { describe, expect, it } from "vitest";
import { dropTime } from "./utils";
import {
  calendarDays,
  canMove,
  dayKey,
  enterOrder,
  groupByDay,
  movedTime,
  postTitle,
  quarterMinute,
  rangeQuery,
  slotPosts,
} from "./utils";

const post = (over: Record<string, unknown> = {}) =>
  ({
    id: "p1",
    text: "Hello",
    status: "SCHEDULED",
    scheduledAt: "2026-12-17T13:00:00.000Z",
    publishedAt: null,
    targets: [],
    ...over,
  }) as never;

describe("calendarDays", () => {
  it("gives the week from Monday", () => {
    const days = calendarDays("week", new Date(2026, 11, 17));
    expect(days).toHaveLength(7);
    expect(dayKey(days[0])).toBe("2026-12-14");
    expect(dayKey(days[6])).toBe("2026-12-20");
  });

  it("gives whole weeks around the month", () => {
    const days = calendarDays("month", new Date(2026, 11, 17));
    expect(dayKey(days[0])).toBe("2026-11-30");
    expect(days).toHaveLength(35);
    expect(dayKey(days[34])).toBe("2027-01-03");
  });
});

describe("rangeQuery", () => {
  it("asks a day wider on each side, since the server cuts whole UTC days", () => {
    const days = calendarDays("week", new Date(2026, 11, 17));
    expect(JSON.parse(rangeQuery(days))).toEqual({
      $gte: "2026-12-13",
      $lte: "2026-12-21",
    });
  });
});

describe("groupByDay", () => {
  it("files posts under their local day, earliest first", () => {
    const late = post({
      id: "b",
      scheduledAt: new Date(2026, 11, 17, 20).toISOString(),
    });
    const early = post({
      id: "a",
      scheduledAt: new Date(2026, 11, 17, 9).toISOString(),
    });
    const draft = post({ id: "c", scheduledAt: null });
    const map = groupByDay([late, early, draft]);
    expect(map.get("2026-12-17")?.map((p: { id: string }) => p.id)).toEqual([
      "a",
      "b",
    ]);
    expect(map.size).toBe(1);
  });
});

describe("slotPosts", () => {
  it("puts posts of the same hour in one slot", () => {
    const a = post({
      id: "a",
      scheduledAt: new Date(2026, 11, 17, 20, 0).toISOString(),
    });
    const b = post({
      id: "b",
      scheduledAt: new Date(2026, 11, 17, 20, 30).toISOString(),
    });
    const c = post({
      id: "c",
      scheduledAt: new Date(2026, 11, 17, 9).toISOString(),
    });
    const slots = slotPosts([c, a, b]);
    expect(slots.map((s) => [s.hour, s.posts.length])).toEqual([
      [9, 1],
      [20, 2],
    ]);
  });
});

describe("canMove", () => {
  const now = new Date(2026, 11, 15, 16);
  it("moves only scheduled posts still to come", () => {
    expect(canMove(post(), now)).toBe(true);
    expect(canMove(post({ status: "SUGGESTED" }), now)).toBe(false);
    expect(canMove(post({ status: "PUBLISHED" }), now)).toBe(false);
    expect(
      canMove(
        post({ scheduledAt: new Date(2026, 11, 15, 15).toISOString() }),
        now,
      ),
    ).toBe(false);
  });
});

describe("movedTime", () => {
  const from = new Date(2026, 11, 17, 20, 15);
  it("keeps the minutes when dropped on an hour", () => {
    expect(movedTime(from, new Date(2026, 11, 18), 19)).toEqual(
      new Date(2026, 11, 18, 19, 15),
    );
  });
  it("keeps the time when dropped on a day", () => {
    expect(movedTime(from, new Date(2026, 11, 24))).toEqual(
      new Date(2026, 11, 24, 20, 15),
    );
  });
});

describe("postTitle", () => {
  it("is the first line that has text", () => {
    expect(postTitle("\n  Flash sale 12h\nChi tiết")).toBe("Flash sale 12h");
  });
});

describe("quarterMinute", () => {
  it("snaps the card's top edge to the nearest quarter it sits in", () => {
    expect(quarterMinute(0, 56)).toBe(0);
    expect(quarterMinute(11, 56)).toBe(15);
    expect(quarterMinute(30, 56)).toBe(30);
    expect(quarterMinute(55, 56)).toBe(45);
    expect(quarterMinute(-20, 56)).toBe(0);
    expect(quarterMinute(200, 56)).toBe(45);
  });
});

describe("dropTime", () => {
  const event = (over: unknown, top?: number) =>
    ({
      active: {
        data: { current: { post: post() } },
        rect: { current: { translated: top === undefined ? null : { top } } },
      },
      over,
    }) as never;
  const local = new Date("2026-12-17T13:00:00.000Z");

  it("is nothing off the grid", () => {
    expect(dropTime(event(null, 0))).toBeNull();
  });
  it("takes the hour and quarter in Tuần", () => {
    const slot = {
      rect: { top: 100, height: 56 },
      data: { current: { day: new Date(2026, 11, 18), hour: 19 } },
    };
    expect(dropTime(event(slot, 128))).toEqual(new Date(2026, 11, 18, 19, 30));
  });
  it("keeps the post's own time in Tháng", () => {
    const cell = {
      rect: { top: 0, height: 120 },
      data: { current: { day: new Date(2026, 11, 24) } },
    };
    expect(dropTime(event(cell, 10))).toEqual(
      new Date(2026, 11, 24, local.getHours(), local.getMinutes()),
    );
  });
});

describe("enterOrder", () => {
  it("numbers posts in time order across the days", () => {
    const days = groupByDay([
      post({ id: "b", scheduledAt: "2026-12-18T02:00:00.000Z" }),
      post({ id: "a", scheduledAt: "2026-12-17T02:00:00.000Z" }),
    ]);
    expect([...enterOrder(days)]).toEqual([
      ["a", 0],
      ["b", 1],
    ]);
  });
});
