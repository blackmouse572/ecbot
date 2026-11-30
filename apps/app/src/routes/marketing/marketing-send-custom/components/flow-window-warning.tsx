import { channelOf } from "@/components/platform-icon/channel-catalog";
import { ExclamationCircle } from "@medusajs/icons";
import type { AccountGetDetailResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_FREE_WINDOW_HOURS } from "../../constants";

type FlowWindowWarningProps = {
  hours?: number;
  /** The channels the audience is on. */
  platforms: AccountGetDetailResponseDto["type"][];
};

/**
 * Shown under a Chờ whose next send lands past the free window of a
 * channel the audience is on: customers there cannot get it.
 */
export const FlowWindowWarning: FC<FlowWindowWarningProps> = ({
  hours,
  platforms,
}) => {
  const { t } = useTranslation();

  if (!hours) return null;

  const closed = new Map<string, number>();

  for (const platform of platforms) {
    const window = MARKETING_FREE_WINDOW_HOURS[platform];

    if (window === undefined || hours <= window) continue;

    closed.set(channelOf(platform).label, window);
  }

  if (!closed.size) return null;

  const channels = [...closed]
    .map(([channel, window]) =>
      t("marketing.custom.flow.windowChannel", { channel, hours: window }),
    )
    .join(", ");

  return (
    <div
      role="note"
      className="bg-ui-tag-orange-bg text-ui-tag-orange-text txt-small flex gap-x-2 rounded-md px-3 py-2"
    >
      <ExclamationCircle className="mt-0.5 shrink-0" />
      <span>{t("marketing.custom.flow.window", { hours, channels })}</span>
    </div>
  );
};
