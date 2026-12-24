import type { MarketingSendListResponseDto } from "@/hooks/api/marketing-sends";
import { useDate } from "@/hooks/use-date";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { rate } from "../utils";
import { SendAudience } from "./send-audience";
import { SendStatus } from "./send-status";

type Props = {
  send: MarketingSendListResponseDto;
  /** The list's number and percent formats, so card and row read alike. */
  number: Intl.NumberFormat;
  percent: Intl.NumberFormat;
};

/** One campaign on a phone: name and status, who and how, then results. */
export const SendCard: FC<Props> = ({ send, number, percent }) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const { sent, queued, replied, lastSentAt } = send.stats;

  return (
    <div className="flex flex-col gap-y-2">
      <div className="flex items-center justify-between gap-x-3">
        <span className="txt-compact-small-plus min-w-0 truncate">
          {send.name}
        </span>
        <SendStatus send={send} switchClassName="flex-row-reverse" />
      </div>
      <div className="flex min-w-0 items-center gap-x-2">
        <SendAudience preset={send.preset} />
        <Text size="small" className="text-ui-fg-subtle truncate">
          {t(`marketing.sends.how.${send.mode}`, {
            date: getShortDate(lastSentAt ?? send.createdAt),
          })}
        </Text>
      </div>
      <Text size="small" className="text-ui-fg-subtle tabular-nums">
        {t("marketing.sends.card.results", {
          sent:
            queued > 0
              ? t("marketing.sends.progress", {
                  sent: number.format(sent),
                  total: number.format(sent + queued),
                })
              : number.format(sent),
          replied: percent.format(rate(replied, sent)),
        })}
      </Text>
    </div>
  );
};
