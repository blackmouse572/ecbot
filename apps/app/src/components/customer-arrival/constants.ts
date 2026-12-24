import type { CustomerArrivalGetResponseDto } from "@repo/client";
import {
  IconCircleDashed,
  IconLink,
  IconMessageCircle,
  IconNews,
  IconSpeakerphone,
  IconWorld,
  type Icon,
} from "@tabler/icons-react";

export type ArrivalKind = CustomerArrivalGetResponseDto["kind"];

/** Each kind's icon and tag colour (DESIGN.md §3 semantic tags). */
export const ARRIVAL_KIND_STYLE: Record<
  ArrivalKind,
  { icon: Icon; className: string }
> = {
  AD: {
    icon: IconSpeakerphone,
    className: "bg-ui-tag-orange-bg text-ui-tag-orange-icon",
  },
  WEBSITE: {
    icon: IconWorld,
    className: "bg-ui-tag-blue-bg text-ui-tag-blue-icon",
  },
  POST: {
    icon: IconNews,
    className: "bg-ui-tag-purple-bg text-ui-tag-purple-icon",
  },
  STORY: {
    icon: IconCircleDashed,
    className: "bg-ui-tag-green-bg text-ui-tag-green-icon",
  },
  LINK: {
    icon: IconLink,
    className: "bg-ui-tag-neutral-bg text-ui-tag-neutral-icon",
  },
  DIRECT: {
    icon: IconMessageCircle,
    className: "bg-ui-tag-neutral-bg text-ui-tag-neutral-icon",
  },
};

/** Referrer groups the API names, as shops know them. */
export const ARRIVAL_REFERRER_NAMES: Record<string, string> = {
  google: "Google",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  shopee: "Shopee",
  lazada: "Lazada",
  zalo: "Zalo",
  youtube: "YouTube",
  threads: "Threads",
  bing: "Bing",
  coccoc: "Cốc Cốc",
};
