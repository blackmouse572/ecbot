import { useMarketingOverview } from "@/hooks/api/marketing-overview";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { SingleColumnPage } from "@repo/ui/layout";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { OverviewArrivals } from "./components/overview-arrivals";
import { OverviewFunnel } from "./components/overview-funnel";
import { OverviewHealth } from "./components/overview-health";
import { OverviewHero } from "./components/overview-hero";
import { OverviewMoves } from "./components/overview-moves";
import { OverviewNudges } from "./components/overview-nudges";
import { OverviewTodos } from "./components/overview-todos";
import { useOverviewRange } from "./use-overview-range";

/**
 * Tổng quan tiếp thị (#502), laid out like Hôm nay: the summary, what the
 * sends did, the week's sends as tiles, where new customers came from, then
 * the funnel beside the stage moves. A phone puts the tiles before the results.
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
      <OverviewHero {...ranged} range={range} setRange={setRange} />
      <div className="flex flex-col gap-y-3">
        <div className="max-sm:order-1">
          <OverviewHealth {...ranged} />
        </div>
        <OverviewTodos {...props} />
      </div>
      <OverviewArrivals range={range} days={days} />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <OverviewFunnel {...props} />
        <div className="flex flex-col gap-y-3">
          <OverviewMoves {...ranged} />
          <OverviewNudges {...ranged} />
        </div>
      </div>
    </SingleColumnPage>
  );
};
