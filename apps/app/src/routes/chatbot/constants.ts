// Chatbot management constants and configurations

import i18n from "@/i18n";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { DEFAULT_CHAT_MODEL, type ChatbotFormData } from "./schemas";

export const CHATBOT_CONSTANTS = {
  PAGE_SIZE: 20,
  ACCOUNTS_PER_PAGE: 50,
  DEFAULT_ACCOUNTS_PAGE: 1,
};

export const CHATBOT_LANGUAGES = {
  ar: "Arabic",
  bn: "Bengali",
  bg: "Bulgarian",
  zh: "Chinese",
  hr: "Croatian",
  cs: "Czech",
  da: "Danish",
  nl: "Dutch",
  en: "English",
  et: "Estonian",
  fi: "Finnish",
  fr: "French",
  de: "German",
  el: "Greek",
  he: "Hebrew",
  hi: "Hindi",
  hu: "Hungarian",
  id: "Indonesian",
  it: "Italian",
  ja: "Japanese",
  km: "Khmer",
  ko: "Korean",
  lv: "Latvian",
  lt: "Lithuanian",
  ms: "Malay",
  no: "Norwegian",
  pl: "Polish",
  pt: "Portuguese",
  ro: "Romanian",
  ru: "Russian",
  sr: "Serbian",
  sk: "Slovak",
  sl: "Slovenian",
  es: "Spanish",
  sw: "Swahili",
  sv: "Swedish",
  th: "Thai",
  tr: "Turkish",
  uk: "Ukrainian",
  vi: "Vietnamese",
} as const;

export const CHATBOT_MODEL_PROVIDERS = {
  openai: "OpenAI",
  google: "Google",
  anthropic: "Anthropic",
  deepseek: "DeepSeek",
} as const;

export const CHATBOT_STATUS_CONFIG: Record<
  ChatbotGetDetailResponseDto["status"],
  {
    label: string;
    color: "green" | "grey";
  }
> = {
  active: {
    label: i18n.t("chatbot.list.columns.statusOptions.active"),
    color: "green" as const,
  },
  inactive: {
    label: i18n.t("chatbot.list.columns.statusOptions.inactive"),
    color: "grey" as const,
  },
  archived: {
    label: i18n.t("chatbot.list.columns.statusOptions.archived"),
    color: "grey" as const,
  },
} as const;

export type ChatbotTypeColor =
  "green" | "red" | "blue" | "orange" | "grey" | "purple";

export interface ChatbotTypeConfigItem {
  label: string;
  color: ChatbotTypeColor;
  icon: string; // icon name from Medusa or Tabler
}

export const CHATBOT_TYPE_CONFIG: Record<
  ChatbotGetDetailResponseDto["type"],
  {
    label: string;
    color: ChatbotTypeColor;
    icon: string; // icon name from Medusa or Tabler
  }
> = {
  beauty: {
    label: i18n.t("chatbot.list.columns.typeOptions.beauty"),
    color: "purple",
    icon: "IconHeartbeat", // Tabler: Heart
  },
  fashion: {
    label: i18n.t("chatbot.list.columns.typeOptions.fashion"),
    color: "purple",
    icon: "IconShirt", // Tabler: Shirt
  },
  restaurant: {
    label: i18n.t("chatbot.list.columns.typeOptions.restaurant"),
    color: "red",
    icon: "IconToolsKitchen2", // Tabler: ToolsKitchen2
  },
  ecommerce: {
    label: i18n.t("chatbot.list.columns.typeOptions.ecommerce"),
    color: "blue",
    icon: "IconShoppingCart", // Tabler: ShoppingCart
  },
  healthcare: {
    label: i18n.t("chatbot.list.columns.typeOptions.healthcare"),
    color: "green",
    icon: "IconHeartbeat", // Tabler: Heartbeat
  },
  finance: {
    label: i18n.t("chatbot.list.columns.typeOptions.finance"),
    color: "green",
    icon: "IconCurrencyDollar", // Tabler: CurrencyDollar
  },
  education: {
    label: i18n.t("chatbot.list.columns.typeOptions.education"),
    color: "orange",
    icon: "IconBook", // Tabler: Book
  },
  travel: {
    label: i18n.t("chatbot.list.columns.typeOptions.travel"),
    color: "blue",
    icon: "IconPlane", // Tabler: Plane
  },
  spa: {
    label: i18n.t("chatbot.list.columns.typeOptions.spa"),
    color: "purple",
    icon: "IconMassage", // Tabler: Massage
  },
  fitness: {
    label: i18n.t("chatbot.list.columns.typeOptions.fitness"),
    color: "green",
    icon: "IconBarbell", // Tabler: Barbell
  },
  automotive: {
    label: i18n.t("chatbot.list.columns.typeOptions.automotive"),
    color: "orange",
    icon: "IconCar", // Tabler: Car
  },
  real_estate: {
    label: i18n.t("chatbot.list.columns.typeOptions.real_estate"),
    color: "blue",
    icon: "IconBuildingSkyscraper", // Tabler: BuildingSkyscraper
  },
  entertainment: {
    label: i18n.t("chatbot.list.columns.typeOptions.entertainment"),
    color: "purple",
    icon: "IconMusic", // Tabler: Music
  },
  other: {
    label: i18n.t("chatbot.list.columns.typeOptions.other"),
    color: "purple",
    icon: "IconCategory", // Tabler: Category
  },
  cosmetics: {
    label: i18n.t("agentBuilder.types.cosmetics"),
    color: "purple",
    icon: "IconSparkles",
  },
  hotel: {
    label: i18n.t("agentBuilder.types.hotel"),
    color: "blue",
    icon: "IconBed",
  },
  home_services: {
    label: i18n.t("agentBuilder.types.home_services"),
    color: "orange",
    icon: "IconHome",
  },
  studio_events: {
    label: i18n.t("agentBuilder.types.studio_events"),
    color: "purple",
    icon: "IconCamera",
  },
  agency: {
    label: i18n.t("agentBuilder.types.agency"),
    color: "blue",
    icon: "IconSpeakerphone",
  },
  health_foods: {
    label: i18n.t("agentBuilder.types.health_foods"),
    color: "green",
    icon: "IconLeaf",
  },
  personal_scheduling: {
    label: i18n.t("agentBuilder.types.personal_scheduling"),
    color: "blue",
    icon: "IconCalendar",
  },
  personal_email: {
    label: i18n.t("agentBuilder.types.personal_email"),
    color: "blue",
    icon: "IconMail",
  },
  personal_tasks: {
    label: i18n.t("agentBuilder.types.personal_tasks"),
    color: "orange",
    icon: "IconChecklist",
  },
  personal_research: {
    label: i18n.t("agentBuilder.types.personal_research"),
    color: "green",
    icon: "IconSearch",
  },
  personal_crm: {
    label: i18n.t("agentBuilder.types.personal_crm"),
    color: "purple",
    icon: "IconAddressBook",
  },
} as const;

export const CHATBOT_FORM_DEFAULTS: Partial<ChatbotFormData> = {
  name: "Bot " + new Date().getTime(),
  autoRead: true,
  typingIndicator: true,
  abandonedIntentFollowup: true,
  extraInstructions: "",
  accounts: [],
  primaryLanguage: "en",
  deferedLanguage: "en",
  welcomeMessage: "",
  fallbackMessage: "",
  type: "beauty",
  modelTextName: DEFAULT_CHAT_MODEL,
  modelTemperature: 1.0,
  guardrailEnabled: false,
  guardrailModelEnabled: false,
  guardrailCustomInstruction: "",
  guardrailEscalateOnBlock: true,
  followupRules: "",
  timezone: null,
};

/**
 * The fields each detail-page card edits in its own drawer. A drawer saves
 * only its card's fields, so it never overwrites what another card shows.
 */
export const CHATBOT_GENERAL_FIELDS = [
  "name",
  "type",
] as const satisfies readonly (keyof ChatbotFormData)[];

export const CHATBOT_LANGUAGE_FIELDS = [
  "primaryLanguage",
  "deferedLanguage",
  "timezone",
] as const satisfies readonly (keyof ChatbotFormData)[];

export const CHATBOT_MESSAGE_FIELDS = [
  "welcomeMessage",
  "fallbackMessage",
  "handoffMessage",
] as const satisfies readonly (keyof ChatbotFormData)[];

/** The shop's handoff and follow-up rules, on the Cách trả lời tab. */
export const CHATBOT_HANDOFF_FIELDS = [
  "handoffKeywords",
  "followupRules",
  "abandonedIntentFollowup",
] as const satisfies readonly (keyof ChatbotFormData)[];

/**
 * The model and the safety filter's options, on the Nâng cao tab. The typing
 * and read switches save from their card, so no drawer holds them.
 */
export const CHATBOT_SETTINGS_FIELDS = [
  "modelTextName",
  "guardrailEnabled",
  "guardrailModelEnabled",
  "guardrailCustomInstruction",
  "guardrailEscalateOnBlock",
  "modelTemperature",
  "maxTokens",
  "handoffFallbackThreshold",
] as const satisfies readonly (keyof ChatbotFormData)[];

/** The hint under each message on the messages card: when it goes out. */
export const CHATBOT_MESSAGE_WHEN_KEYS = {
  welcomeMessage: "chatbot.details.messages.welcomeWhen",
  fallbackMessage: "chatbot.details.messages.fallbackWhen",
  handoffMessage: "chatbot.details.messages.handoffWhen",
} as const satisfies Record<(typeof CHATBOT_MESSAGE_FIELDS)[number], string>;

/**
 * Cards with their own edit drawer, keyed by the `edit/:section` slug. The
 * general card's drawer is plain `edit`; any other slug closes the drawer.
 */
export const CHATBOT_EDIT_SECTIONS = {
  language: {
    path: "edit/language",
    titleKey: "chatbot.details.language.editTitle",
    fields: CHATBOT_LANGUAGE_FIELDS,
  },
  messages: {
    path: "edit/messages",
    titleKey: "chatbot.details.messages.editTitle",
    fields: CHATBOT_MESSAGE_FIELDS,
  },
  handoff: {
    path: "edit/handoff",
    titleKey: "chatbot.details.handoff.editTitle",
    fields: CHATBOT_HANDOFF_FIELDS,
  },
  settings: {
    path: "edit/settings",
    titleKey: "chatbot.details.settings.editTitle",
    fields: CHATBOT_SETTINGS_FIELDS,
  },
} as const satisfies Record<
  string,
  { path: `edit/${string}`; titleKey: string; fields: readonly string[] }
>;

/** Profile groups shown before "Show more": who the agent is and how it sounds. */
export const CHATBOT_PROFILE_VISIBLE_GROUPS = 2;

/**
 * Above this many prompt tokens from the actions an agent has on (one tool, or
 * all of them together), warn the owner that answers get slower and cost more.
 */
export const MCP_HEAVY_PROMPT_TOKENS = 10_000;

/** The agent page's tabs, in order; `?tab=` picks one. */
export const CHATBOT_DETAIL_TABS = [
  "overview",
  "behaviour",
  "knowledge",
  "advanced",
] as const;

export type ChatbotDetailTab = (typeof CHATBOT_DETAIL_TABS)[number];
