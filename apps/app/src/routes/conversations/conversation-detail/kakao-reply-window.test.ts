import { describe, expect, it } from "vitest";
import { KAKAO_REPLY_WINDOW_MS, kakaoReplyWindow } from "./kakao-reply-window";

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

describe("kakaoReplyWindow", () => {
  it("is open until 290 s after the customer's message", () => {
    expect(kakaoReplyWindow([inbound(60_000)], now)).toEqual({
      state: "open",
      deadline: now - 60_000 + KAKAO_REPLY_WINDOW_MS,
    });
  });

  it("expires once the time has run out", () => {
    const sent = KAKAO_REPLY_WINDOW_MS + 1;
    expect(kakaoReplyWindow([inbound(sent)], now)).toEqual({
      state: "expired",
      since: at(sent),
    });
  });

  it("is used once a reply went out after the customer's message", () => {
    const messages = [inbound(60_000), outbound(30_000, "SENT")];
    expect(kakaoReplyWindow(messages, now)).toEqual({ state: "used" });
  });

  it("counts a reply still sending as used", () => {
    const messages = [inbound(60_000), outbound(1_000, "PENDING")];
    expect(kakaoReplyWindow(messages, now).state).toBe("used");
  });

  it("stays open when the only reply failed", () => {
    const messages = [inbound(60_000), outbound(30_000, "FAILED")];
    expect(kakaoReplyWindow(messages, now).state).toBe("open");
  });

  it("opens again when the customer writes after a reply", () => {
    const messages = [
      inbound(120_000),
      outbound(90_000, "SENT"),
      inbound(10_000),
    ];
    expect(kakaoReplyWindow(messages, now).state).toBe("open");
  });

  it("has nothing to answer when the customer never wrote", () => {
    expect(kakaoReplyWindow([], now)).toEqual({ state: "none" });
  });
});
