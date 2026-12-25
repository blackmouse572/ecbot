import {
  CHANNELS,
  channelOf,
  type Channel,
} from "@/components/platform-icon/channel-catalog";
import type { MarketingOverviewFunnelDto } from "@/hooks/api/marketing-overview";
import { ROUTES } from "@/routes/constants";
import {
  MARKETING_SEND_NAME_MAX,
  MARKETING_SEND_STATE_COLOR,
  MARKETING_SEND_STATUS_COLOR,
} from "./constants";
import type { JourneyStage, StageKey } from "./types";

/** The Customers list filtered to one stage, or to Lâu không nhắn. */
export const customersAtStage = (workspaceSlug: string, stage: StageKey) =>
  `/${workspaceSlug}/${ROUTES.Customers}?${
    stage === "DORMANT" ? "dormant=true" : `stage=${stage}`
  }`;

/** Nhân bản: a new send filled in from `sendId`. */
export const copySendPath = (workspaceSlug: string, sendId: string) =>
  `/${workspaceSlug}/${ROUTES.Marketing}/custom?from=${sendId}`;

/**
 * The copy's name within the cap, cutting the original's name so the
 * "(bản sao)" part stays.
 */
export const copyNameOf = (name: string, format: (name: string) => string) => {
  const over = format(name).length - MARKETING_SEND_NAME_MAX;

  return format(over > 0 ? name.slice(0, -over) : name);
};

/**
 * One funnel band per channel, in the catalog's order. A page and an account
 * of the same platform share a band, so their counts add up per stage.
 */
export const funnelSeries = (
  funnel: MarketingOverviewFunnelDto[],
  stages: JourneyStage[],
): { channel: Channel; counts: number[] }[] =>
  CHANNELS.flatMap((channel) => {
    const rows = funnel.filter((row) => channelOf(row.platform) === channel);
    if (rows.length === 0) return [];
    return [
      {
        channel,
        counts: stages.map((stage) =>
          rows.reduce(
            (sum, row) =>
              sum + (row.stages.find((s) => s.stage === stage)?.count ?? 0),
            0,
          ),
        ),
      },
    ];
  });

/** Đang tự gửi, Đã tắt tự gửi or Gửi 1 lần. */
export const sendStatus = (send: {
  mode: "ONCE" | "AUTO";
  active: boolean;
}): keyof typeof MARKETING_SEND_STATUS_COLOR =>
  send.mode === "ONCE" ? "ONCE" : send.active ? "ACTIVE" : "OFF";

/**
 * Where a send stands on the Chiến dịch list: a one-off send is going out
 * (offers waiting, or customers still in its steps), done, or done with
 * failed offers; an auto-send runs or is stopped.
 */
export const sendState = (send: {
  mode: "ONCE" | "AUTO";
  active: boolean;
  stats: { queued: number; failed: number; inProgress: number };
}): keyof typeof MARKETING_SEND_STATE_COLOR => {
  if (send.mode === "AUTO") return send.active ? "RUNNING" : "STOPPED";
  if (send.stats.queued > 0 || send.stats.inProgress > 0) return "SENDING";
  return send.stats.failed > 0 ? "FAILED" : "DONE";
};

/** Share of `part` in `whole`, 0 when nothing was sent. */
export const rate = (part: number, whole: number) =>
  whole > 0 ? part / whole : 0;

/**
 * A row's count once the shop unticked some customers: "1/3" when only
 * some of them stay ticked, else the count alone.
 */
export const pickedOf = (
  picked: number | undefined,
  total: number,
  format: (value: number) => string,
) =>
  picked === undefined || picked === total
    ? format(total)
    : `${format(picked)}/${format(total)}`;

/** The pending-delete id of a competitor, so its column hides at once. */
export const competitorKey = (competitor: { name: string }) =>
  `marketing-competitor-${competitor.name}`;
