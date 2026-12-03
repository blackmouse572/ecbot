import { describe, expect, it } from "vitest";
import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
// SAFETY (whole file): fixtures fill only the fields these helpers read.
import { channelGroups, postTime, splitTargets } from "./utils";

const target = (
  accountType: string,
  status: "PENDING" | "PUBLISHED" | "FAILED",
) =>
  ({
    accountId: `${accountType}-${status}`,
    accountName: accountType,
    accountType,
    status,
  }) as MarketingPostGetResponseDto["targets"][number];

describe("Bài đăng utils", () => {
  it("counts the accounts of each kind, in the order they first appear", () => {
    expect(
      channelGroups([
        target("FACEBOOK_PAGE", "PUBLISHED"),
        target("TELEGRAM_BOT", "PUBLISHED"),
        target("FACEBOOK_PAGE", "FAILED"),
      ]),
    ).toEqual([
      { type: "FACEBOOK_PAGE", count: 2 },
      { type: "TELEGRAM_BOT", count: 1 },
    ]);
  });

  it("splits the accounts that did not get the post from those that did", () => {
    const post = {
      targets: [
        target("FACEBOOK_PAGE", "FAILED"),
        target("TELEGRAM_BOT", "PUBLISHED"),
        target("THREADS_ACCOUNT", "PENDING"),
      ],
    } as MarketingPostGetResponseDto;

    const { failed, published } = splitTargets(post);
    expect(failed.map((t) => t.accountType)).toEqual(["FACEBOOK_PAGE"]);
    expect(published.map((t) => t.accountType)).toEqual(["TELEGRAM_BOT"]);
  });

  it("shows when the post went out, else when it is set to go", () => {
    expect(
      postTime({
        publishedAt: "2026-12-03T13:00:00Z",
        scheduledAt: "2026-12-03T12:00:00Z",
      } as MarketingPostGetResponseDto),
    ).toBe("2026-12-03T13:00:00Z");
    expect(
      postTime({
        publishedAt: null,
        scheduledAt: "2026-12-05T13:00:00Z",
      } as MarketingPostGetResponseDto),
    ).toBe("2026-12-05T13:00:00Z");
    expect(postTime({} as MarketingPostGetResponseDto)).toBeNull();
  });
});
