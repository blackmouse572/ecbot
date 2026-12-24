import type { ENUM_POLICY_SUBJECT } from "@repo/auth";
import {
  IconBook,
  IconCircleCheck,
  IconHandStop,
  IconReceipt,
} from "@tabler/icons-react";

// Handoff reasons the API stores as codes; anything else (a guardrail or
// operator reason) is free text and is shown as written.
export const HANDOFF_REASON_CODES = [
  "keyword_trigger",
  "tag_trigger",
  "fallback_threshold",
  "promised_staff",
] as const;

// Below this width the conversations area stacks like a mobile app: list,
// then thread, then customer details, one screen at a time.
export const SMALL_SCREEN_QUERY = "(max-width: 768px)";

// Search param holding the stacked customer details screen on small screens.
export const PANEL_PARAM = "panel";
export const CUSTOMER_PANEL = "customer";

// Customer data rights (export and permanent erasure) are their own subject,
// held by the workspace owner and admins only, not by Members.
export const CUSTOMER_DATA_SUBJECT: ENUM_POLICY_SUBJECT = "CUSTOMER_DATA";

// Lọc nhanh, in the order they show, and the list param each one sets (under
// the "conv" prefix). Đã xử lý is the status filter's Resolved value.
export const QUICK_FILTER_PARAMS = {
  waiting: { key: "waiting", value: "1" },
  pendingOrder: { key: "pendingOrder", value: "1" },
  openGap: { key: "openGap", value: "1" },
  resolved: { key: "status", value: "RESOLVED" },
} as const;

// Lọc nhanh icons, in tag colours by meaning: orange waits on a person, green
// is an order, blue is the agent's knowledge, grey is done.
export const QUICK_FILTER_ICONS = {
  waiting: {
    Icon: IconHandStop,
    tone: "bg-ui-tag-orange-bg text-ui-tag-orange-icon",
  },
  pendingOrder: {
    Icon: IconReceipt,
    tone: "bg-ui-tag-green-bg text-ui-tag-green-icon",
  },
  openGap: { Icon: IconBook, tone: "bg-ui-tag-blue-bg text-ui-tag-blue-icon" },
  resolved: { Icon: IconCircleCheck, tone: "text-ui-fg-muted" },
} as const;
