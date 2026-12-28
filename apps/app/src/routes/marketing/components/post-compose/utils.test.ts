import { describe, expect, it } from "vitest";
import {
  fromPost,
  postPlatforms,
  postProblems,
  roomLeft,
  toLocalInput,
  toPostBody,
  withPostDay,
  withPostTime,
} from "./utils";

const accounts = [
  { id: "tg", type: "TELEGRAM_BOT" },
  { id: "fb1", type: "FACEBOOK_PAGE" },
  { id: "ig", type: "INSTAGRAM_PAGE" },
  { id: "fb2", type: "FACEBOOK_PAGE" },
  { id: "zalo", type: "ZALO_PAGE" },
] as const;

const form = (over = {}) => ({
  text: "Hộp quà Tết",
  imageUrls: [] as string[],
  variants: {} as Record<string, string>,
  accountIds: ["fb1", "ig"],
  when: "now" as const,
  publishAt: "",
  ...over,
});

describe("postPlatforms", () => {
  it("lists each chosen channel once, in a fixed order", () => {
    expect(postPlatforms([...accounts], ["tg", "fb2", "fb1", "zalo"])).toEqual([
      "FACEBOOK",
      "TELEGRAM",
    ]);
  });
});

describe("postProblems", () => {
  it("names Instagram without a photo, and a version too long for its channel", () => {
    expect(
      postProblems(form({ text: "x".repeat(600) }), [
        "FACEBOOK",
        "INSTAGRAM",
        "THREADS",
      ]),
    ).toEqual([
      { platform: "INSTAGRAM", kind: "image" },
      { platform: "THREADS", kind: "long" },
    ]);
  });

  it("checks a channel's own version instead of the shared text", () => {
    expect(
      postProblems(
        form({ text: "x".repeat(600), variants: { THREADS: "ngắn" } }),
        ["THREADS"],
      ),
    ).toEqual([]);
  });
});

describe("toPostBody", () => {
  it("sends now without a time, keeping only the chosen channels' own versions", () => {
    expect(
      toPostBody(
        form({
          variants: {
            INSTAGRAM: "bản IG",
            THREADS: "bản Threads",
            FACEBOOK: "",
          },
        }),
        ["FACEBOOK", "INSTAGRAM"],
      ),
    ).toEqual({
      text: "Hộp quà Tết",
      imageUrls: [],
      variants: { INSTAGRAM: "bản IG" },
      accountIds: ["fb1", "ig"],
      publishAt: null,
      draft: false,
    });
  });

  it("schedules at the picked local time, or keeps a draft", () => {
    const at = "2026-12-09T20:00";
    expect(
      toPostBody(form({ when: "later", publishAt: at }), []).publishAt,
    ).toBe(new Date(at).toISOString());
    expect(toPostBody(form(), [], true)).toMatchObject({
      draft: true,
      publishAt: null,
    });
  });
});

describe("fromPost", () => {
  it("opens a scheduled post on its time, and a draft on Đăng ngay", () => {
    const post = {
      id: "p1",
      text: "Bộ dưỡng ẩm",
      imageUrls: ["https://cdn/a.jpg"],
      variants: { THREADS: "ngắn" },
      status: "SCHEDULED",
      scheduledAt: "2026-12-09T13:00:00.000Z",
      targets: [{ accountId: "fb1" }, { accountId: "tg" }],
    } as never;

    expect(fromPost(post)).toEqual({
      text: "Bộ dưỡng ẩm",
      imageUrls: ["https://cdn/a.jpg"],
      variants: { THREADS: "ngắn" },
      accountIds: ["fb1", "tg"],
      when: "later",
      publishAt: toLocalInput(new Date("2026-12-09T13:00:00.000Z")),
    });
    expect(
      fromPost({
        ...(post as object),
        status: "DRAFT",
        scheduledAt: null,
      } as never).when,
    ).toBe("now");
  });
});

describe("post time picker", () => {
  it("sets the day and keeps the time already picked", () => {
    expect(withPostDay("2030-12-09T20:30", new Date(2030, 11, 24))).toBe(
      "2030-12-24T20:30",
    );
  });

  it("starts a new day at 9 AM", () => {
    expect(withPostDay("", new Date(2030, 11, 24))).toBe("2030-12-24T09:00");
  });

  it("sets the time and keeps the day", () => {
    expect(withPostTime("2030-12-09T20:30", "07:15")).toBe("2030-12-09T07:15");
  });
});

describe("roomLeft", () => {
  it("names the channel closest to its limit, counting its own version", () => {
    expect(roomLeft(["FACEBOOK", "THREADS"], "x".repeat(189), {})).toEqual({
      platform: "THREADS",
      left: 311,
      max: 500,
    });
    expect(
      roomLeft(["FACEBOOK", "THREADS"], "x".repeat(189), {
        THREADS: "short",
      }),
    ).toEqual({ platform: "THREADS", left: 495, max: 500 });
  });

  it("goes below zero when a version is too long, and is null with no channel", () => {
    expect(roomLeft(["THREADS"], "x".repeat(520), {})?.left).toBe(-20);
    expect(roomLeft([], "Tết", {})).toBeNull();
  });
});
