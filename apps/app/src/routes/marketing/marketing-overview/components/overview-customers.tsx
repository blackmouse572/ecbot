import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Badge, Container, Heading, Skeleton, Text, clx } from "@medusajs/ui";
import { statChange } from "@repo/ui/charts";
import { IconChevronRight, IconUsers } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { StageIcon } from "../../components/stage-icon";
import { useStageLabel } from "../../components/stage-label";
import type { StageKey } from "../../types";
import { customersAtStage } from "../../utils";
import { OverviewStageBar } from "./overview-stage-bar";

type Props = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
};

/**
 * Khách của bạn: every customer by stage, then one row per stage that opens
 * its customers. Read only: the jobs above hold the buttons.
 */
export const OverviewCustomers: FC<Props> = ({ overview, isLoading }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const label = useStageLabel();
  const { workspaceSlug } = useWorkspaceParams();

  // Lâu không nhắn has no count at the start of the range, so no change.
  const rows: { stage: StageKey; current: number; previous?: number }[] = [
    ...(overview?.stages ?? []),
    { stage: "DORMANT", current: overview?.dormant ?? 0 },
  ];

  return (
    <Container className="overflow-hidden p-0">
      <div className="flex items-center gap-x-2 px-6 pb-3 pt-4 max-sm:px-4">
        <IconUsers className="text-ui-fg-muted size-4" />
        <Heading level="h2">{t("marketing.overview.customersCard")}</Heading>
        {overview && (
          <Badge size="2xsmall" color="grey" className="tabular-nums">
            {t("marketing.overview.customers", {
              count: overview.total,
              value: f.number(overview.total),
            })}
          </Badge>
        )}
      </div>
      {isLoading || !overview ? (
        <div className="border-t px-6 py-4">
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <>
          <div className="px-6 pb-4 empty:hidden max-sm:px-4">
            <OverviewStageBar stages={overview.stages} />
          </div>
          <ul className="divide-ui-border-base divide-y border-t">
            {rows.map(({ stage, current, previous }) => {
              const change = statChange(current, previous);
              return (
                <li key={stage}>
                  <Link
                    to={customersAtStage(workspaceSlug, stage)}
                    className="hover:bg-ui-bg-base-hover focus-visible:shadow-borders-focus flex items-center gap-x-3 px-6 py-3 outline-none max-sm:px-4"
                  >
                    <StageIcon stage={stage} size="small" />
                    <Text size="small" leading="compact" className="flex-1">
                      {label(stage)}
                    </Text>
                    {!!change && (
                      <Text
                        size="xsmall"
                        className={clx(
                          "tabular-nums",
                          change < 0
                            ? "text-ui-tag-red-text"
                            : "text-ui-tag-green-text",
                        )}
                      >
                        {f.signed(change)}
                      </Text>
                    )}
                    <Text size="small" weight="plus" className="tabular-nums">
                      {f.number(current)}
                    </Text>
                    <IconChevronRight className="text-ui-fg-muted size-4" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Container>
  );
};
