import { historyImportPollMs } from "@/components/account-history-import";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { TELEGRAM_CHANNEL_POLL_MS } from "../constants";

/**
 * How often the account page refetches: it follows a running import, and a
 * Telegram bot page keeps checking so a channel the shop just made the bot an
 * admin of shows up without a reload.
 */
export const accountPollMs = (
  account?: AccountGetDetailResponseDto,
): number | false => {
  const importMs = historyImportPollMs([account?.historyImport]);
  if (account?.type !== "TELEGRAM_BOT") return importMs;
  return importMs === false
    ? TELEGRAM_CHANNEL_POLL_MS
    : Math.min(importMs, TELEGRAM_CHANNEL_POLL_MS);
};
