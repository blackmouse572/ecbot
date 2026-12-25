import type { AccountGetDetailResponseDto } from "@repo/client";
import type { MarketingOverviewTodoDto } from "@/hooks/api/marketing-overview";
import type {
  AudienceCondition,
  AudienceField,
  AudienceMatch,
  AudienceOperator,
  JourneyStage,
  PostPart,
  ProfileSection,
  StageKey,
} from "./types";

/** The journey stages, in order. */
export const JOURNEY_STAGES: JourneyStage[] = [
  "NEW",
  "INTERESTED",
  "ASKED_PRICE",
  "BOUGHT_ONCE",
  "BOUGHT_REPEAT",
];

export type StageTone = "blue" | "purple" | "orange" | "green" | "grey";

/** Each stage's colour, shared by its icon and its tag. */
export const STAGE_TONE: Record<StageKey, StageTone> = {
  NEW: "blue",
  INTERESTED: "purple",
  ASKED_PRICE: "orange",
  BOUGHT_ONCE: "green",
  BOUGHT_REPEAT: "green",
  DORMANT: "grey",
};

/** A stage's share of the stage bar on Tổng quan tiếp thị. Mua lại takes
 * the darker green so it reads apart from Đã mua 1 lần beside it. */
export const STAGE_BAR_CLASS: Record<JourneyStage, string> = {
  NEW: "bg-ui-tag-blue-icon",
  INTERESTED: "bg-ui-tag-purple-icon",
  ASKED_PRICE: "bg-ui-tag-orange-icon",
  BOUGHT_ONCE: "bg-ui-tag-green-icon",
  BOUGHT_REPEAT: "bg-ui-tag-green-text",
};

/** The icon takes the stage colour; its box stays the plain avatar. */
export const STAGE_ICON_CLASS: Record<StageTone, string> = {
  blue: "text-ui-tag-blue-icon",
  purple: "text-ui-tag-purple-icon",
  orange: "text-ui-tag-orange-icon",
  green: "text-ui-tag-green-icon",
  grey: "text-ui-tag-neutral-icon",
};

/**
 * The stage each "Việc nên làm" row sits under. Lâu không nhắn is not who
 * the win-back row picks, so that row shows the label without a count.
 */
export const TODO_STAGE: Record<MarketingOverviewTodoDto["key"], StageKey> = {
  NEW: "NEW",
  INTERESTED: "INTERESTED",
  ASKED_PRICE: "ASKED_PRICE",
  CROSS_SELL: "BOUGHT_ONCE",
  REPURCHASE: "BOUGHT_REPEAT",
  WIN_BACK: "DORMANT",
};

/** Giọng văn the AI writes in. */
export const MARKETING_DRAFT_TONES = ["FRIENDLY", "POLITE", "PLAYFUL"] as const;

/** Dài hơn, Ngắn hơn: rewrites that keep the tone. */
export const MARKETING_DRAFT_LENGTHS = ["LONGER", "SHORTER"] as const;

/** Tự gửi mỗi ngày first: it is the one we recommend. */
export const MARKETING_SEND_MODES = ["AUTO", "ONCE"] as const;

export const MARKETING_SEND_TEXT_MAX = 1000;

/** Customers a send can leave out by hand, and rows per page in their list. */
export const MARKETING_SEND_EXCLUDED_MAX = 1000;
export const MARKETING_SEND_CUSTOMERS_PAGE_SIZE = 10;

/** The API's bounds for Cài đặt gửi tin. */
export const MARKETING_SETTINGS_LIMITS = {
  maxPer30Days: 10,
  restAfter: 10,
  restDays: 365,
  stopKeywords: 10,
};

/** Hours a shop picks send times from, "HH:00". */
export const MARKETING_SEND_HOURS = Array.from(
  { length: 24 },
  (_, hour) => `${String(hour).padStart(2, "0")}:00`,
);

/** Đã gửi: rows per page, and the query its tabs, search and pages use. */
export const MARKETING_SENDS_PAGE_SIZE = 20;

export const MARKETING_SENDS_QUERY_PARAMS = [
  "page",
  "search",
  "mode",
  "order",
  "preset",
  "active",
];

export const MARKETING_SEND_REPLIES_PAGE_SIZE = 5;

/** Trạng thái on the Chiến dịch list (DESIGN.md §3 ramps). */
export const MARKETING_SEND_STATE_COLOR = {
  SENDING: "blue",
  DONE: "green",
  FAILED: "red",
  RUNNING: "green",
  STOPPED: "grey",
} as const;

export const MARKETING_SEND_STATUS_COLOR = {
  ACTIVE: "green",
  OFF: "grey",
  ONCE: "grey",
} as const;

export const MARKETING_SEND_NAME_MAX = 120;

export const MARKETING_SEND_REPLY_STATUS_COLOR = {
  ORDERED: "green",
  STOPPED: "red",
  WAITING: "orange",
  BOT: "blue",
} as const;

/**
 * Tạo tuỳ chỉnh: the fields a condition row picks from. Kênh is not one:
 * the shop ticks channels beside the count instead.
 */
export const AUDIENCE_FIELDS: AudienceField[] = [
  "STAGE",
  "PRODUCT_GROUP_ASKED",
  "PRODUCT_GROUP_BOUGHT",
  "LAST_MESSAGE",
  "ORDERED_AFTER_PRICE",
  "ORDER_COUNT",
  "TOTAL_SPEND",
  "LABEL",
];

/** The operators each field takes, as the API checks them. */
export const AUDIENCE_OPERATORS: Record<AudienceField, AudienceOperator[]> = {
  STAGE: ["IN", "NOT_IN"],
  PRODUCT_GROUP_ASKED: ["IN"],
  PRODUCT_GROUP_BOUGHT: ["IN"],
  LAST_MESSAGE: ["WITHIN_DAYS", "OLDER_THAN_DAYS"],
  ORDERED_AFTER_PRICE: ["NO", "YES"],
  ORDER_COUNT: ["AT_LEAST", "AT_MOST"],
  TOTAL_SPEND: ["AT_LEAST", "AT_MOST"],
  LABEL: ["IN", "NOT_IN"],
  CHANNEL: ["IN", "NOT_IN"],
  PAGE: ["IN", "NOT_IN"],
};

/** Rows the channel card writes from its ticks; the shop never sees them. */
export const AUDIENCE_CARD_FIELDS: AudienceField[] = ["CHANNEL", "PAGE"];

/** Operators that read `values`; the day, count and amount ones `number`. */
export const AUDIENCE_LIST_OPERATORS: AudienceOperator[] = ["IN", "NOT_IN"];

export const AUDIENCE_NUMBER_OPERATORS: AudienceOperator[] = [
  "WITHIN_DAYS",
  "OLDER_THAN_DAYS",
  "AT_LEAST",
  "AT_MOST",
];

export const AUDIENCE_MATCHES: AudienceMatch[] = ["ALL", "ANY"];

/** The API counts at most 20 conditions, the Kênh row from the ticks included. */
export const AUDIENCE_MAX_CONDITIONS = 20;

/** Rows a shop can add, leaving room for the Kênh row. */
export const AUDIENCE_MAX_ROWS = AUDIENCE_MAX_CONDITIONS - 1;
export const AUDIENCE_MAX_DAYS = 3650;
export const SAVED_AUDIENCES_PAGE_SIZE = 20;

export type AudienceTemplate = {
  key: "ASKED_NOT_BOUGHT" | "BOUGHT_ONCE" | "ALL_BUYERS" | "QUIET";
  /** Rows as the form holds them: every row carries its values list. */
  conditions: (AudienceCondition & { values: string[] })[];
};

/** "Bắt đầu nhanh từ mẫu": each fills the condition rows, all matching. */
export const AUDIENCE_TEMPLATES: AudienceTemplate[] = [
  {
    key: "ASKED_NOT_BOUGHT",
    conditions: [
      { field: "STAGE", operator: "IN", values: ["ASKED_PRICE"] },
      { field: "ORDERED_AFTER_PRICE", operator: "NO", values: [] },
    ],
  },
  {
    key: "BOUGHT_ONCE",
    conditions: [
      { field: "ORDER_COUNT", operator: "AT_MOST", values: [], number: 1 },
      { field: "ORDER_COUNT", operator: "AT_LEAST", values: [], number: 1 },
      {
        field: "LAST_MESSAGE",
        operator: "OLDER_THAN_DAYS",
        values: [],
        number: 30,
      },
    ],
  },
  {
    key: "ALL_BUYERS",
    conditions: [
      { field: "ORDER_COUNT", operator: "AT_LEAST", values: [], number: 1 },
    ],
  },
  {
    key: "QUIET",
    conditions: [
      {
        field: "LAST_MESSAGE",
        operator: "OLDER_THAN_DAYS",
        values: [],
        number: 60,
      },
    ],
  },
];

/** Tạo tuỳ chỉnh: Tin 2 and on, buttons under a message, and steps. */
export const MARKETING_FOLLOW_UPS_MAX = 4;
export const MARKETING_BUTTONS_MAX = 3;
export const MARKETING_BUTTON_LABEL_MAX = 20;
export const MARKETING_STEPS_MAX = 20;
export const MARKETING_WAIT_MAX_HOURS = 720;

/** A new Chờ, and the one put before each added Tin. */
export const MARKETING_WAIT_DEFAULT_HOURS = 24;

/** Hours after the customer's last message each channel still takes a send. */
export const MARKETING_FREE_WINDOW_HOURS: Partial<
  Record<AccountGetDetailResponseDto["type"], number>
> = {
  FACEBOOK_PAGE: 24,
  INSTAGRAM_PAGE: 24,
  WHATSAPP_BUSINESS: 24,
  ZALO_PAGE: 48,
};

// SAFETY: the keys of MARKETING_FREE_WINDOW_HOURS are account types.
export const MARKETING_WINDOW_PLATFORMS = Object.keys(
  MARKETING_FREE_WINDOW_HOURS,
) as AccountGetDetailResponseDto["type"][];

/** "Thêm bước", in the order the menu lists them. */
export const MARKETING_STEP_TYPES = [
  "WAIT",
  "SEND",
  "IF_REPLIED",
  "TAG",
  "HANDOVER",
] as const;

/** Xem trước: the channels a message is previewed on. */
export const MARKETING_PREVIEW_CHANNELS = [
  "FACEBOOK_PAGE",
  "INSTAGRAM_PAGE",
  "ZALO_PAGE",
] as const;

/**
 * Xem trước: how each channel's chat draws a message from the page, so the
 * preview changes with the channel even when the message has no buttons.
 * The colours are the channels' own light chat, not ours, so they stay
 * the same in dark mode.
 */
export const MARKETING_PREVIEW_CHAT: Record<
  (typeof MARKETING_PREVIEW_CHANNELS)[number],
  { chat: string; bubble: string; buttons: string; button: string }
> = {
  FACEBOOK_PAGE: {
    chat: "bg-white",
    bubble: "rounded-[18px] bg-[#f0f0f0] text-[#050505]",
    buttons:
      "divide-y divide-[#e4e6eb] overflow-hidden rounded-[14px] border border-[#e4e6eb] bg-white",
    button: "text-[#0866ff]",
  },
  INSTAGRAM_PAGE: {
    chat: "bg-white",
    bubble: "rounded-[22px] bg-[#efefef] text-black",
    buttons: "flex flex-col gap-y-1",
    button: "rounded-xl border border-[#dbdbdb] bg-white text-black",
  },
  ZALO_PAGE: {
    chat: "bg-[#e2e9f1]",
    bubble: "rounded-[10px] bg-white text-[#081c36] shadow-sm",
    buttons: "",
    button: "",
  },
};

/** Bài đăng: rows per page, and the query its tabs, search and pages use. */
export const MARKETING_POSTS_PAGE_SIZE = 20;

export const MARKETING_POSTS_QUERY_PARAMS = ["page", "search", "tab"];

/**
 * Bài đăng tabs and the post statuses each one lists. Gợi ý shows cards, not
 * the table; Tất cả is every post that is not a suggestion.
 */
export const MARKETING_POST_TABS = {
  SUGGESTED: ["SUGGESTED"],
  all: ["DRAFT", "SCHEDULED", "PUBLISHING", "PUBLISHED", "FAILED"],
  SCHEDULED: ["SCHEDULED", "PUBLISHING"],
  PUBLISHED: ["PUBLISHED"],
  DRAFT: ["DRAFT"],
  FAILED: ["FAILED"],
} as const;

export type MarketingPostTab = keyof typeof MARKETING_POST_TABS;

export const MARKETING_POST_STATUS_COLOR = {
  SUGGESTED: "purple",
  DRAFT: "grey",
  SCHEDULED: "blue",
  PUBLISHING: "blue",
  PUBLISHED: "green",
  FAILED: "red",
} as const;

/** Accounts whose Bật đăng bài reopens their sign-in with the publish scope. */
export const MARKETING_POST_ENABLE_PLATFORM = {
  FACEBOOK_PAGE: "FACEBOOK_ACCOUNT",
  INSTAGRAM_PAGE: "INSTAGRAM_ACCOUNT",
} as const;

/** The account types a post can go to, and the version each one uses. */
export const MARKETING_POST_PLATFORM = {
  FACEBOOK_PAGE: "FACEBOOK",
  INSTAGRAM_PAGE: "INSTAGRAM",
  THREADS_ACCOUNT: "THREADS",
  TELEGRAM_BOT: "TELEGRAM",
} as const;

export type MarketingPostAccountType = keyof typeof MARKETING_POST_PLATFORM;

/** What each channel takes, as the API checks it. */
export const MARKETING_POST_LIMIT = {
  FACEBOOK: { maxText: 5000, needsImage: false },
  INSTAGRAM: { maxText: 2200, needsImage: true },
  THREADS: { maxText: 500, needsImage: false },
  TELEGRAM: { maxText: 4096, needsImage: false },
} as const;

export const MARKETING_POST_MAX_TEXT = 5000;
export const MARKETING_POST_MAX_IMAGES = 10;
export const MARKETING_POST_MAX_ACCOUNTS = 30;
/** Instagram's limit, the lowest of the four. */
export const MARKETING_POST_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
/** Photos are made JPEG at most this wide before upload. */
export const MARKETING_POST_IMAGE_MAX_WIDTH = 1440;

/** Ngày đăng: 1 Monday (T2) to 7 Sunday (CN). */
export const MARKETING_POST_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const MARKETING_POST_SUGGEST_MAX_PER_WEEK = 7;
export const MARKETING_POST_SUGGEST_SOURCES = [
  "KNOWLEDGE",
  "OFFERS",
  "QUESTIONS",
  "HOLIDAYS",
] as const;

/** Channel names as the channels write them. */
export const MARKETING_POST_PLATFORM_LABEL = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  THREADS: "Threads",
  TELEGRAM: "Telegram",
} as const;

/** Bài đăng's top tabs, in order; `calendar` is the page with no ?part. */
export const MARKETING_POST_PARTS: PostPart[] = [
  "calendar",
  "messages",
  "voice",
  "competitors",
];

/** The content profile drawers (posts/profile/:section). */
export const MARKETING_PROFILE_SECTIONS: ProfileSection[] = [
  "messages",
  "pillars",
  "voice",
  "samples",
  "facts",
  "competitor",
  "dates",
];

/** The API's caps on the content profile (MARKETING_PROFILE_LIMIT). */
export const MARKETING_PROFILE_LIMITS = {
  messages: 3,
  pillars: 6,
  personality: 2,
  words: 20,
  word: 40,
  samples: 3,
  competitors: 5,
  gaps: 6,
  line: 300,
  sentence: 500,
  sample: 2200,
  name: 80,
  url: 500,
  shopDates: 20,
} as const;

/** Cách nói choices, the agent profile's ids (`@repo/agent-blueprint`). */
export const MARKETING_PROFILE_FORMALITY = [
  "casual",
  "balanced",
  "formal",
] as const;
export const MARKETING_PROFILE_PERSONALITY = [
  "warm",
  "expert",
  "playful",
  "premium",
  "energetic",
  "calm",
] as const;

/** Xưng hô pairs offered in Cách nói; the shop can type its own. */
export const MARKETING_PROFILE_ADDRESS = [
  { self: "em", customer: "anh chị" },
  { self: "mình", customer: "bạn" },
  { self: "shop", customer: "bạn" },
  { self: "tôi", customer: "quý khách" },
] as const;

/** Pillar colours, in order, so Mục tiêu and 30 ngày qua line up. */
export const MARKETING_PILLAR_BAR_CLASS = [
  "bg-ui-tag-blue-icon",
  "bg-ui-tag-purple-icon",
  "bg-ui-tag-orange-icon",
  "bg-ui-tag-green-icon",
  "bg-ui-tag-red-icon",
  "bg-ui-tag-neutral-icon",
] as const;

/** The source tag on a profile line: who stands behind it. */
export const MARKETING_PROFILE_SOURCE_COLOR = {
  USER: "grey",
  DATA: "green",
  AI: "orange",
} as const;

/** A gap's fixed label and its colour. */
export const MARKETING_PROFILE_GAP_COLOR = {
  WIN: "green",
  LEARN: "blue",
  SKIP: "grey",
} as const;

/** Dịp sắp tới: the rail's open state, kept per browser. */
export const MARKETING_OCCASIONS_RAIL_KEY = "ecbot:marketing-occasions-rail";

/** Tổng quan asks for at most this many jobs a week (Jaden, 2026-12-24). */
export const OVERVIEW_JOBS_MAX = 3;

/** A date with no post this close gets a job on Tổng quan. */
export const OVERVIEW_OCCASION_DAYS = 14;

/** AI soạn hồ sơ: the last finished run the shop closed the card for. */
export const MARKETING_PROFILE_DRAFT_SEEN_KEY =
  "ecbot:marketing-profile-draft-seen";
