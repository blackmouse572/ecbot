import type { DitherTone } from "@/components/common/dither/dither";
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

/**
 * Each kind's icon, its tag colour (DESIGN.md §3 semantic tags) as icon text,
 * box background and bar fill, and the dither tone of its chat card, if any.
 */
export const ARRIVAL_KIND_STYLE: Record<
  ArrivalKind,
  {
    icon: Icon;
    className: string;
    box: string;
    bar: string;
    tone?: DitherTone;
  }
> = {
  AD: {
    icon: IconSpeakerphone,
    className: "text-ui-tag-orange-icon",
    box: "[&>div]:bg-ui-tag-orange-bg",
    bar: "bg-ui-tag-orange-icon",
    tone: "orange",
  },
  WEBSITE: {
    icon: IconWorld,
    className: "text-ui-tag-blue-icon",
    box: "[&>div]:bg-ui-tag-blue-bg",
    bar: "bg-ui-tag-blue-icon",
    tone: "blue",
  },
  POST: {
    icon: IconNews,
    className: "text-ui-tag-purple-icon",
    box: "[&>div]:bg-ui-tag-purple-bg",
    bar: "bg-ui-tag-purple-icon",
    tone: "purple",
  },
  STORY: {
    icon: IconCircleDashed,
    className: "text-ui-tag-green-icon",
    box: "[&>div]:bg-ui-tag-green-bg",
    bar: "bg-ui-tag-green-icon",
    tone: "green",
  },
  LINK: {
    icon: IconLink,
    className: "text-ui-tag-neutral-icon",
    box: "[&>div]:bg-ui-tag-neutral-bg",
    bar: "bg-ui-border-strong",
  },
  DIRECT: {
    icon: IconMessageCircle,
    className: "text-ui-tag-neutral-icon",
    box: "[&>div]:bg-ui-tag-neutral-bg",
    bar: "bg-ui-tag-neutral-icon",
  },
};

/** The kinds in the order chips and legends list them. */
export const ARRIVAL_KINDS = Object.keys(ARRIVAL_KIND_STYLE) as ArrivalKind[];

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
