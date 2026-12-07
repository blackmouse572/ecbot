import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Heading, Text } from "@medusajs/ui";
import { StatCard } from "@repo/ui/charts";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type OverviewHealthProps = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
  /** Length of the range the comparison covers. */
  days: number;
};

/** What the offers did, and whether the shop messages too much. */
export const OverviewHealth: FC<OverviewHealthProps> = ({
  overview,
  isLoading,
  days,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();

  const h = overview?.health;
  const count = (diff: number) => f.signed(diff);
  const points = (diff: number) =>
    t("general.changePoints", { value: f.signed(diff) });

  return (
    <div className="flex flex-col gap-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
        <Heading level="h2">{t("marketing.overview.health.title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("marketing.overview.period", { days })}
        </Text>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label={t("marketing.overview.health.sent")}
          current={h?.sent}
          previous={h?.sentPrevious}
          format={f.number}
          formatChange={count}
          isLoading={isLoading}
        />
        <StatCard
          label={t("marketing.overview.health.replyRate")}
          current={h?.replyRate ?? undefined}
          previous={h?.replyRatePrevious ?? undefined}
          format={f.percent}
          formatChange={points}
          rate
          isLoading={isLoading}
        />
        <StatCard
          label={t("marketing.overview.health.orders")}
          current={h?.orders}
          previous={h?.ordersPrevious}
          format={f.number}
          formatChange={count}
          isLoading={isLoading}
        />
        <StatCard
          label={t("marketing.overview.health.optOuts")}
          current={h?.optOuts}
          previous={h?.optOutsPrevious}
          format={f.number}
          formatChange={count}
          lowerIsBetter
          isLoading={isLoading}
        />
        <StatCard
          label={t("marketing.overview.health.paused")}
          current={h?.paused}
          format={f.number}
          hint={t("marketing.overview.health.pausedHint")}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};
