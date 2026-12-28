import { addDays } from "date-fns";
import {
  KB_LINK_ERRORS,
  KB_LINK_PROVIDERS,
  KB_LINK_UPDATE_DAYS,
  type KbLinkProvider,
} from "../constants";

/**
 * A link the API reads as a shared file, not by crawling. Keep in step with
 * apps/api `utils/shared-file-url.util.ts` and apps/ai `links/`.
 */
const SHARED_FILE_URL =
  /^https?:\/\/docs\.google\.com\/(spreadsheets|document|presentation)\/d\/[A-Za-z0-9_-]{6,}/;
const NOTION_URL =
  /^https?:\/\/((www\.)?notion\.so|[a-z0-9-]+\.notion\.site)\/[^?#]*([0-9a-f]{32}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})/i;

const AIRTABLE_URL =
  /^https?:\/\/(www\.)?airtable\.com\/(embed\/)?(app[A-Za-z0-9]{14}\/)?shr[A-Za-z0-9]{14}([/?#]|$)/;

// The letter says what opens the file: w Word, x Excel.
const ONEDRIVE_URL =
  /^https?:\/\/(1drv\.ms\/([wx])\/|onedrive\.live\.com\/:([wx]):\/)\S+/;

export function isSharedFileUrl(url: unknown): boolean {
  return typeof url === "string" && providerFromUrl(url) !== undefined;
}

export type LinkPart = { name: string; rows: number };

/** A shared file's item, as the API keeps it in `metadata`. */
export type LinkSource = {
  provider: KbLinkProvider;
  title?: string;
  parts: LinkPart[];
  rows: number;
  words: number;
  /** Last update, good or failed. */
  checkedAt?: string;
  /** Why the last update failed; the agent keeps the copy it had. */
  error?: string;
  /** Weekly updates stopped after failing 3 times in a row. */
  paused: boolean;
};

const isProvider = (value: unknown): value is KbLinkProvider =>
  typeof value === "string" && value in KB_LINK_PROVIDERS;

export function readLinkSource(
  metadata: Record<string, unknown> | undefined | null,
): LinkSource | undefined {
  const link = metadata?.link as Record<string, unknown> | undefined;
  if (!link || !isProvider(link.provider)) return undefined;
  const parts = Array.isArray(link.parts)
    ? (link.parts as LinkPart[]).filter(
        (part) => typeof part?.name === "string",
      )
    : [];
  return {
    provider: link.provider,
    title: typeof link.title === "string" ? link.title : undefined,
    parts,
    rows: Number(link.rows ?? 0),
    words: Number(link.words ?? 0),
    checkedAt:
      typeof metadata?.linkCheckedAt === "string"
        ? metadata.linkCheckedAt
        : undefined,
    error:
      typeof metadata?.linkError === "string" ? metadata.linkError : undefined,
    paused: metadata?.linkPaused === true,
  };
}

const REASON_KEYS: Record<string, string> = {
  [KB_LINK_ERRORS.notShared]: "knowledge_item.link.reason.notShared",
  [KB_LINK_ERRORS.tooManyRows]: "knowledge_item.link.reason.tooManyRows",
  [KB_LINK_ERRORS.storageFull]: "knowledge_item.link.reason.storageFull",
};

/** A failed update's reason in a few words, for a list line or an alert title. */
export function linkReasonKey(error: string): string {
  return REASON_KEYS[error] ?? "knowledge_item.link.reason.unreadable";
}

/** When the weekly update reads the file again. */
export function nextLinkUpdate(
  checkedAt: string | undefined,
): Date | undefined {
  return checkedAt
    ? addDays(new Date(checkedAt), KB_LINK_UPDATE_DAYS)
    : undefined;
}

const URL_PROVIDERS: Record<string, KbLinkProvider> = {
  spreadsheets: "google_sheets",
  document: "google_docs",
  presentation: "google_slides",
};

/** The app a shared-file link opens in, read from the link alone. */
export function providerFromUrl(url: string): KbLinkProvider | undefined {
  const link = url.trim();
  if (NOTION_URL.test(link)) return "notion";
  if (AIRTABLE_URL.test(link)) return "airtable";
  const onedrive = ONEDRIVE_URL.exec(link);
  if (onedrive)
    return (onedrive[2] ?? onedrive[3]) === "x"
      ? "onedrive_excel"
      : "onedrive_word";
  const match = SHARED_FILE_URL.exec(link);
  return match ? URL_PROVIDERS[match[1]] : undefined;
}
