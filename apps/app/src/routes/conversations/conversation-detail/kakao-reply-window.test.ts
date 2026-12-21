import { describe, expect, it } from "vitest";
import {
  KAKAO_REPLY_WINDOW_MS,
  isKakaoReplyWindowClosed,
} from "./kakao-reply-window";

const now = new Date("2026-01-02T00:00:00Z").getTime();
const at = (msAgo: number) => new Date(now - msAgo).toISOString();
const inbound = (msAgo: number) => ({
  direction: "INBOUND" as const,
  dateSent: at(msAgo),
});
const outbound = (msAgo: number, status: "SENT" | "FAILED" | "PENDING") => ({
  direction: "OUTBOUND" as const,
  dateSent: at(msAgo),
  status,
});

describe("isKakaoReplyWindowClosed", () => {
  it("stays open right after the customer writes", () => {
    expect(isKakaoReplyWindowClosed([inbound(60_000)], now)).toBe(false);
  });

  it("closes once the 5-minute callback has run out", () => {
    expect(
      isKakaoReplyWindowClosed([inbound(KAKAO_REPLY_WINDOW_MS + 1)], now),
    ).toBe(true);
  });

  it("closes once a reply went out after the customer's message", () => {
    const messages = [inbound(60_000), outbound(30_000, "SENT")];
    expect(isKakaoReplyWindowClosed(messages, now)).toBe(true);
  });

  it("stays open when the only reply failed", () => {
    const messages = [inbound(60_000), outbound(30_000, "FAILED")];
    expect(isKakaoReplyWindowClosed(messages, now)).toBe(false);
  });

  it("opens again when the customer writes after a reply", () => {
    const messages = [
      inbound(120_000),
      outbound(90_000, "SENT"),
      inbound(10_000),
    ];
    expect(isKakaoReplyWindowClosed(messages, now)).toBe(false);
  });

  it("is closed when the customer never wrote", () => {
    expect(isKakaoReplyWindowClosed([], now)).toBe(true);
  });
});
