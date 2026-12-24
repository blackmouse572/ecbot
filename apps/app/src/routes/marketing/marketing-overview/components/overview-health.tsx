import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { RateRing } from "@/routes/dashboard/components/analytics/rate-ring";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Text } from "@medusajs/ui";
import { statChange } from "@repo/ui/charts";
import {
  IconBellOff,
  IconMessageReply,
  IconSend,
  IconShoppingBag,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ResultCard } from "./result-card";

type OverviewHealthProps = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
  /** Length of the range the comparison covers. */
  days: number;
};

/**
 * What the sends did over the range against the range before: four big
 * numbers, each with its change and two short bars. Dừng nhận tin also says
 * how many customers have paused offers for now.
 */
export const OverviewHealth: FC<OverviewHealthProps> = ({
  overview,
  isLoading,
  days,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const h = overview?.health;

  const count = (
    current?: number,
    previous?: number,
    lowerIsBetter = false,
  ) => {
    const change = statChange(current, previous);
    return change
      ? {
          change: f.signed(change),
          better: lowerIsBetter ? change < 0 : change > 0,
        }
      : {};
  };
  const pair = (previous: number, current: number, format = f.number) => ({
    before: [previous, format(previous)] as [number, string],
    now: [current, format(current)] as [number, string],
  });
  const rateChange = h && statChange(h.replyRate, h.replyRatePrevious, true);

  return (
    <div
      data-testid="overview-results"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <ResultCard
        icon={<IconSend />}
        label={t("marketing.overview.health.sent")}
        value={h && f.number(h.sent)}
        {...count(h?.sent, h?.sentPrevious)}
        compare={h && pair(h.sentPrevious, h.sent)}
        days={days}
        isLoading={isLoading}
      />
      <ResultCard
        icon={<IconMessageReply />}
        label={t("marketing.overview.health.replyRate")}
        value={h && (h.replyRate === null ? "-" : f.percent(h.replyRate))}
        change={
          rateChange
            ? t("general.changePoints", { value: f.signed(rateChange) })
            : undefined
        }
        better={!!rateChange && rateChange > 0}
        compare={
          h && h.replyRate !== null && h.replyRatePrevious !== null
            ? {
                before: [h.replyRatePrevious, f.percent(h.replyRatePrevious)],
                now: [h.replyRate, f.percent(h.replyRate)],
              }
            : undefined
        }
        aside={
          h?.replyRate != null && (
            <RateRing
              percent={h.replyRate}
              className="text-ui-tag-green-icon -my-1"
            />
          )
        }
        days={days}
        isLoading={isLoading}
      />
      <ResultCard
        icon={<IconShoppingBag />}
        label={t("marketing.overview.health.orders")}
        value={h && f.number(h.orders)}
        {...count(h?.orders, h?.ordersPrevious)}
        compare={h && pair(h.ordersPrevious, h.orders)}
        days={days}
        isLoading={isLoading}
      />
      <ResultCard
        icon={<IconBellOff />}
        label={t("marketing.overview.health.optOuts")}
        value={h && f.number(h.optOuts)}
        {...count(h?.optOuts, h?.optOutsPrevious, true)}
        compare={h && pair(h.optOutsPrevious, h.optOuts)}
        footer={
          h && (
            <div>
              <Text size="xsmall" className="text-ui-fg-subtle">
                {t("marketing.overview.results.paused", {
                  value: f.number(h.paused),
                })}
              </Text>
              <Text size="xsmall" className="text-ui-fg-muted max-sm:hidden">
                {t("marketing.overview.health.pausedHint")}
              </Text>
            </div>
          )
        }
        days={days}
        isLoading={isLoading}
      />
    </div>
  );
};
