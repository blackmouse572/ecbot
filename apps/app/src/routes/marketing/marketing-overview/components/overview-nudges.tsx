import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Heading, Text } from "@medusajs/ui";
import { StatCard } from "@repo/ui/charts";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type OverviewNudgesProps = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
  /** Length of the range the comparison covers. */
  days: number;
};

/**
 * What the bot's own nudges to customers who asked the price did. Hidden
 * while no agent has "Nhắc khách hỏi giá chưa mua" on.
 */
export const OverviewNudges: FC<OverviewNudgesProps> = ({
  overview,
  isLoading,
  days,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();

  const n = overview?.nudges;
  if (!n) return null;
  const count = (diff: number) => f.signed(diff);

  return (
    <div className="flex flex-col gap-y-3" data-testid="overview-nudges">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1">
        <Heading level="h2">{t("marketing.overview.nudges.title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("marketing.overview.period", { days })}
        </Text>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard
          label={t("marketing.overview.nudges.sent")}
          current={n.sent}
          previous={n.sentPrevious}
          format={f.number}
          formatChange={count}
          isLoading={isLoading}
        />
        <StatCard
          label={t("marketing.overview.nudges.replied")}
          current={n.replied}
          previous={n.repliedPrevious}
          format={f.number}
          formatChange={count}
          isLoading={isLoading}
        />
        <StatCard
          label={t("marketing.overview.nudges.orders")}
          current={n.orders}
          previous={n.ordersPrevious}
          format={f.number}
          formatChange={count}
          isLoading={isLoading}
        />
        <StatCard
          label={t("marketing.overview.nudges.notNeeded")}
          current={n.notNeeded}
          previous={n.notNeededPrevious}
          format={f.number}
          formatChange={count}
          hint={t("marketing.overview.nudges.notNeededHint")}
          isLoading={isLoading}
        />
      </div>
    </div>
  );
};
