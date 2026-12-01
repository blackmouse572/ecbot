import type { AccountGetDetailResponseDto } from "@repo/client";

/** How far back an import can reach, in days; the API accepts only these. */
export const HISTORY_IMPORT_DAYS = [30, 90, 180] as const;

export type HistoryImportDays = (typeof HISTORY_IMPORT_DAYS)[number];

export const DEFAULT_HISTORY_IMPORT_DAYS: HistoryImportDays = 90;

/** Channel types whose old messages Ecbot can import (Messenger for now). */
const IMPORTABLE_TYPES: ReadonlySet<AccountGetDetailResponseDto["type"]> =
  new Set(["FACEBOOK_PAGE"]);

export const canImportHistory = (type: AccountGetDetailResponseDto["type"]) =>
  IMPORTABLE_TYPES.has(type);

/** Connect-dialog platforms whose channels can import old messages. */
const IMPORTING_PLATFORMS: ReadonlySet<string> = new Set(["FACEBOOK_ACCOUNT"]);

export const platformImportsHistory = (platform?: string | null) =>
  !!platform && IMPORTING_PLATFORMS.has(platform);
