import {
  IconArrowsSplit,
  IconBook2,
  IconMessageChatbot,
  IconPhotoScan,
  IconTags,
} from "@tabler/icons-react";

/**
 * The feature rows, in the order the page shows them (Doop S4). The helper
 * jobs (guardrail, extraction, drafts) are given out with the providers and
 * stay off the page.
 */
export const AI_FEATURE_ROWS = [
  { job: "CHAT_MODEL", Icon: IconMessageChatbot },
  { job: "CLASSIFIER_MODEL", Icon: IconTags },
  { job: "VISION_MODEL", Icon: IconPhotoScan },
  { job: "DECISION_MODEL", Icon: IconArrowsSplit },
  { job: "KNOWLEDGE_SEARCH", Icon: IconBook2 },
] as const;

export const AI_FEATURE_STATE_COLOR = {
  ON: "green",
  FALLBACK: "orange",
  OFF: "grey",
} as const;
