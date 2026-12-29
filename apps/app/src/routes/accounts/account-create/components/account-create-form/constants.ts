import type { RequestPaginationDto } from "@/libs/query-types";

/** The agents the connect dialog offers: the five made most recently,
 * leaving out archived ones, which cannot answer. */
export const LINK_AGENT_CHATBOT_QUERY = {
  page: 1,
  perPage: 5,
  orderBy: "createdAt",
  orderDirection: "DESC" as const,
  status: "active,inactive",
} satisfies Partial<RequestPaginationDto> & { status: string };

/** Tooltip on a skipped account that another workspace already has. */
export const LINKED_ELSEWHERE_TOOLTIP = {
  login: "accounts.link.success.linkedElsewhereLogin",
  page: "accounts.link.success.linkedElsewhere",
} as const;

/** Logins that bring several channels, picked in the Chọn kênh step, and
 * what those channels are called. */
export const PICK_CHANNEL_NOUN: Partial<Record<string, "page" | "number">> = {
  FACEBOOK_ACCOUNT: "page",
  WHATSAPP_BUSINESS: "number",
};

/** The API's answer when the sign-in behind a Chọn kênh step has expired. */
export const LINK_SELECTION_EXPIRED_STATUS_CODE = 7016;
