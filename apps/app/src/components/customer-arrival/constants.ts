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
    className: "text-ui-tag-orange-icon",
  },
  WEBSITE: {
    icon: IconWorld,
    className: "text-ui-tag-blue-icon",
  },
  POST: {
    icon: IconNews,
    className: "text-ui-tag-purple-icon",
  },
  STORY: {
    icon: IconCircleDashed,
    className: "text-ui-tag-green-icon",
  },
  LINK: {
    icon: IconLink,
    className: "text-ui-tag-neutral-icon",
  },
  DIRECT: {
    icon: IconMessageCircle,
    className: "text-ui-tag-neutral-icon",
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
