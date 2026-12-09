import { useMarketingOverview } from "@/hooks/api/marketing-overview";
import {
  ANALYTICS_RANGES,
  type AnalyticsRange,
} from "@/hooks/api/workspace-analytics";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { CogSixTooth, Plus } from "@medusajs/icons";
import { Button, Container, Heading, Select } from "@medusajs/ui";
import { Can } from "@repo/auth";
import { SingleColumnPage } from "@repo/ui/layout";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { OverviewFunnel } from "./components/overview-funnel";
import { OverviewHealth } from "./components/overview-health";
import { OverviewNudges } from "./components/overview-nudges";
import { OverviewMoves } from "./components/overview-moves";
import { OverviewTodos } from "./components/overview-todos";
import { useOverviewRange } from "./use-overview-range";

/** Tổng quan tiếp thị (#502): each Việc nên làm row opens its send drawer. */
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
      <Container className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <Heading level="h1">{t("marketing.overview.title")}</Heading>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            size="small"
            value={range}
            onValueChange={(value) => setRange(value as AnalyticsRange)}
          >
            <Select.Trigger
              className="w-[160px]"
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
          <Can I="update" a="MARKETING">
            <Button size="small" variant="secondary" asChild>
              <Link to="settings">
                <CogSixTooth />
                {t("marketing.settings.title")}
              </Link>
            </Button>
          </Can>
          <Can I="create" a="MARKETING">
            <Button size="small" asChild>
              <Link to="custom">
                <Plus />
                {t("marketing.custom.open")}
              </Link>
            </Button>
          </Can>
        </div>
      </Container>
      <OverviewTodos {...props} />
      <OverviewFunnel {...props} />
      <OverviewMoves {...ranged} />
      <OverviewHealth {...ranged} />
      <OverviewNudges {...ranged} />
    </SingleColumnPage>
  );
};
