import { describe, expect, it } from "vitest";
import { TELEGRAM_CHANNEL_POLL_MS } from "../constants";
import { accountPollMs } from "./account-poll-ms";

const chat = { id: "-100", title: "Lumi Deals" };

describe("accountPollMs", () => {
  it("keeps polling a Telegram bot that already has a channel, so a second one shows up", () => {
    expect(
      accountPollMs({
        type: "TELEGRAM_BOT",
        telegramPostChats: [chat],
        telegramPostChatId: chat.id,
      } as never),
    ).toBe(TELEGRAM_CHANNEL_POLL_MS);
  });

  it("does not poll other accounts with nothing running", () => {
    expect(accountPollMs({ type: "FACEBOOK_PAGE" } as never)).toBe(false);
  });

  it("follows a running import when it polls faster", () => {
    expect(
      accountPollMs({
        type: "FACEBOOK_PAGE",
        historyImport: { status: "RUNNING" },
      } as never),
    ).toBe(10_000);
  });
});
