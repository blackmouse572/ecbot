import i18n from "i18next";
import {
  IconFileText,
  IconLink,
  IconTextPlus,
  IconClock,
  IconCheck,
  IconAlertCircle,
  IconLoader2,
  IconX,
} from "@tabler/icons-react";

export type KBTypeColor = "blue" | "green" | "purple" | "orange";
export type KBStatusColor = "blue" | "green" | "grey" | "red" | "orange";

export interface KBTypeConfigItem {
  label: string;
  color: KBTypeColor;
  icon: string;
}

export interface KBStatusConfigItem {
  label: string;
  color: KBStatusColor;
  icon: string;
}

export const KB_TYPE_CONFIG: Record<
  string,
  {
    label: string;
    color: KBTypeColor;
    icon: string;
  }
> = {
  FILE: {
    label: i18n.t("knowledgeBase.type.FILE"),
    color: "blue",
    icon: "IconFileText",
  },
  URL: {
    label: i18n.t("knowledgeBase.type.URL"),
    color: "green",
    icon: "IconLink",
  },
  TEXT: {
    label: i18n.t("knowledgeBase.type.TEXT"),
    color: "purple",
    icon: "IconTextPlus",
  },
  // Images are stored apart but shown as files: one kind of upload.
  MEDIA: {
    label: i18n.t("knowledgeBase.type.FILE"),
    color: "blue",
    icon: "IconFileText",
  },
};

/** The types the filters offer; FILE also finds MEDIA (see kbTypeFilter). */
export const KB_FILTER_TYPES = ["FILE", "URL", "TEXT"];

export const KB_STATUS_CONFIG: Record<
  string,
  {
    label: string;
    color: KBStatusColor;
    icon: string;
  }
> = {
  DRAFT: {
    label: i18n.t("knowledgeBase.status.DRAFT"),
    color: "grey",
    icon: "IconClock",
  },
  // Queued to learn (set again on Xử lý lại), so it reads as waiting.
  READY: {
    label: i18n.t("knowledgeBase.status.READY"),
    color: "blue",
    icon: "IconClock",
  },
  PROCESSING: {
    label: i18n.t("knowledgeBase.status.PROCESSING"),
    color: "blue",
    icon: "IconLoader2",
  },
  COMPLETED: {
    label: i18n.t("knowledgeBase.status.COMPLETED"),
    color: "green",
    icon: "IconCheck",
  },
  FAILED: {
    label: i18n.t("knowledgeBase.status.FAILED"),
    color: "red",
    icon: "IconX",
  },
};

export const KB_TYPE_ICON_COMPONENTS = {
  IconFileText,
  IconLink,
  IconTextPlus,
};

export const KB_STATUS_ICON_COMPONENTS = {
  IconClock,
  IconCheck,
  IconAlertCircle,
  IconLoader2,
  IconX,
};

export const KB_QUERY_PARAMS = [
  "page",
  "perPage",
  "type",
  "status",
  "tags",
  "search",
  "order",
];

/**
 * Errors a shared file (Google Sheets, Docs, Slides) stores, as apps/ai
 * (LINK_NOT_SHARED, LINK_TOO_MANY_ROWS) and apps/api
 * (KNOWLEDGE_LINK_STORAGE_FULL_ERROR) write them.
 */
export const KB_LINK_ERRORS = {
  notShared:
    "This file is not shared publicly. Share it so anyone with the link can view, then process it again.",
  tooManyRows:
    "This file has more than 5,000 rows. Split it into smaller files, then add each link.",
  storageFull:
    "This file has more text than your plan's knowledge storage has room for. Delete some knowledge or upgrade your plan, then update it again.",
} as const;

// Errors stored on a failed item (apps/ai modules/rag/constants.py, apps/api
// knowledge-ingest.constant.ts), mapped to translation keys. Anything else is
// shown as stored.
export const KB_INGEST_ERROR_KEYS: Record<string, string> = {
  "This page is not publicly reachable. Use a link anyone can open on the internet, not localhost or a private network address.":
    "knowledge_item.ingestErrors.urlNotPublic",
  "Could not read this page. Check that the link opens in a browser without signing in, then process it again.":
    "knowledge_item.ingestErrors.urlFetchFailed",
  "Your workspace has no AI tokens left. Top up or renew your plan, then process this item again.":
    "knowledge_item.ingestErrors.noTokens",
  "This website has more text than your plan's knowledge storage has room for. Delete some knowledge or upgrade your plan, then process it again.":
    "knowledge_item.ingestErrors.storageFull",
  [KB_LINK_ERRORS.notShared]: "knowledge_item.ingestErrors.linkNotShared",
  [KB_LINK_ERRORS.tooManyRows]: "knowledge_item.ingestErrors.linkTooManyRows",
  [KB_LINK_ERRORS.storageFull]: "knowledge_item.ingestErrors.linkStorageFull",
};

/** Images: each is saved as a MEDIA item, read by the vision model. */
export const KB_IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp"];
/** Documents: each is saved as a FILE item, read for its text. */
export const KB_DOCUMENT_MIMES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "text/html",
];
export const KB_FILE_MAX_BYTES = 5 * 1024 * 1024;
/** Files picked in one go; each becomes its own item. */
export const KB_MAX_FILES = 50;

/** Most pages one website item may read; matches the API's limit. */
export const KB_URL_MAX_PAGES = 50;
/** Shared links the API reads directly (Google files by export, Notion pages, Airtable views, OneDrive Word and Excel). */
export const KB_LINK_PROVIDERS = {
  google_sheets: {
    name: "Google Sheets",
    logo: "/images/knowledge/google-sheets.svg",
  },
  google_docs: {
    name: "Google Docs",
    logo: "/images/knowledge/google-docs.svg",
  },
  google_slides: {
    name: "Google Slides",
    logo: "/images/knowledge/google-slides.svg",
  },
  notion: {
    name: "Notion",
    logo: "/images/knowledge/notion.svg",
  },
  airtable: {
    name: "Airtable",
    logo: "/images/knowledge/airtable.svg",
  },
  onedrive_excel: {
    name: "Excel",
    logo: "/images/knowledge/microsoft-excel.svg",
  },
  onedrive_word: {
    name: "Word",
    logo: "/images/knowledge/microsoft-word.svg",
  },
} as const;
export type KbLinkProvider = keyof typeof KB_LINK_PROVIDERS;
/** Days between a shared file's automatic updates (the API's weekly run). */
export const KB_LINK_UPDATE_DAYS = 7;
/** How long Cập nhật ngay waits for the new copy before it lets go. */
export const KB_LINK_UPDATE_WAIT_MS = 2 * 60_000;
/** How often it looks for the new copy meanwhile. */
export const KB_LINK_UPDATE_POLL_MS = 3_000;
/** Rows one shared file may have; the API refuses more. */
export const KB_LINK_MAX_ROWS = 5000;
/** Wait after typing before a pasted link is checked. */
export const KB_LINK_CHECK_DEBOUNCE_MS = 400;
/** Uploads running at once, so a big batch does not flood the API. */
export const KB_UPLOAD_CONCURRENCY = 3;

// Most items one "select all matching" request links; the API cuts off the rest.
export const KB_BATCH_FILTER_MAX = 2000;
