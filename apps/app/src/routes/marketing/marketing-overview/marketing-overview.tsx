import { useMarketingOverview } from "@/hooks/api/marketing-overview";
import {
  ANALYTICS_RANGES,
  type AnalyticsRange,
} from "@/hooks/api/workspace-analytics";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Heading, Select } from "@medusajs/ui";
import { SingleColumnPage } from "@repo/ui/layout";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { OverviewArrivals } from "./components/overview-arrivals";
import { OverviewCustomers } from "./components/overview-customers";
import { OverviewFunnel } from "./components/overview-funnel";
import { OverviewHealth } from "./components/overview-health";
import { OverviewHero } from "./components/overview-hero";
import { OverviewMoves } from "./components/overview-moves";
import { OverviewNudges } from "./components/overview-nudges";
import { useOverviewRange } from "./use-overview-range";

/**
 * Tổng quan tiếp thị for an owner who is not a marketer: this week's jobs
 * (at most three, one button each), what marketing did and where new
 * customers came from, then the customers by stage and how they moved. Everything below the jobs is to read.
 */
export const MarketingOverview = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { range, days, setRange } = useOverviewRange();
  const { overview, isLoading, isError, error } = useMarketingOverview(
    workspaceSlug,
    range,
  );

  if (isError) {
    throw error;
  }

  const props = { overview, isLoading };
  const ranged = { ...props, days };

  return (
    <SingleColumnPage>
      <Helmet>
        <title>{t("marketing.overview.title")} - Ecbot</title>
      </Helmet>
      <OverviewHero overview={overview} days={days} />
      <div className="flex flex-col gap-y-3">
        <div className="flex items-center justify-between gap-x-3 px-1">
          <Heading level="h2">{t("marketing.overview.resultsTitle")}</Heading>
          <Select
            size="small"
            value={range}
            onValueChange={(value) => setRange(value as AnalyticsRange)}
          >
            <Select.Trigger
              className="w-[136px] sm:w-[160px]"
              aria-label={t("marketing.overview.range")}
            >
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {ANALYTICS_RANGES.map((value) => (
                <Select.Item key={value} value={value}>
                  {t(`dashboard.analytics.range.${value}`)}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
        </div>
        <OverviewHealth {...ranged} />
        <OverviewArrivals range={range} days={days} />
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <OverviewCustomers {...props} />
        <div className="flex flex-col gap-y-3">
          <OverviewMoves {...ranged} />
          <OverviewNudges {...ranged} />
        </div>
      </div>
      <OverviewFunnel {...props} />
    </SingleColumnPage>
  );
};
