import { CHANNELS } from "@/components/platform-icon/channel-catalog";
import type {
  AccountGetDetailResponseDto,
  AccountHistoryImportResponseDto,
} from "@repo/client";

/** How far back an import can reach, in days; the API accepts only these. */
export const HISTORY_IMPORT_DAYS = [30, 90, 180] as const;

export type HistoryImportDays = (typeof HISTORY_IMPORT_DAYS)[number];

export const DEFAULT_HISTORY_IMPORT_DAYS: HistoryImportDays = 90;

/** Channel types whose old messages Ecbot can import (Messenger for now). */
const IMPORTABLE_TYPES: ReadonlySet<AccountGetDetailResponseDto["type"]> =
  new Set(["FACEBOOK_PAGE"]);

export const canImportHistory = (type: AccountGetDetailResponseDto["type"]) =>
  IMPORTABLE_TYPES.has(type);

/** Whether the connect dialog shows its Import step for this platform. */
export const platformImportsHistory = (platform?: string | null) =>
  CHANNELS.some((c) => c.connectAs === platform && c.importsHistory);

/**
 * How often a page showing an import refetches it, per status. Waiting for an
 * agent can last days, so it polls slowly; settled imports do not poll.
 */
export const HISTORY_IMPORT_POLL_MS: Record<
  AccountHistoryImportResponseDto["status"],
  number | false
> = {
  RUNNING: 10_000,
  PAUSED: 60_000,
  WAITING_AGENT: 60_000,
  QUEUED: 60_000,
  FULL: false,
  DONE: false,
  FAILED: false,
};

/** The fastest poll any of these imports needs, or false when all settled. */
export const historyImportPollMs = (
  imports: (AccountHistoryImportResponseDto | null | undefined)[],
): number | false => {
  const intervals = imports.flatMap((item) => {
    const ms = item ? HISTORY_IMPORT_POLL_MS[item.status] : false;
    return ms === false ? [] : [ms];
  });

  return intervals.length ? Math.min(...intervals) : false;
};
