import { Dither } from "@/components/common/dither/dither";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import {
  ANALYTICS_RANGES,
  type AnalyticsRange,
} from "@/hooks/api/workspace-analytics";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { CogSixTooth, Plus } from "@medusajs/icons";
import {
  Button,
  Container,
  Heading,
  IconButton,
  Select,
  Skeleton,
  Text,
} from "@medusajs/ui";
import { Can } from "@repo/auth";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { OverviewDoFirst } from "./overview-do-first";
import { OverviewStageBar } from "./overview-stage-bar";

type Props = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
  range: AnalyticsRange;
  days: number;
  setRange: (range: AnalyticsRange) => void;
};

const strong = <span className="text-ui-fg-base font-medium tabular-nums" />;

/**
 * The top of Tổng quan tiếp thị, laid out like Hôm nay: how many customers
 * to message this week, one sentence on what the sends brought, every
 * customer by stage, and the one send to do first. A phone keeps the range
 * and the two actions (Cài đặt gửi tin inside ⋯) on the first line and
 * leaves Nên làm trước to the tiles below.
 */
export const OverviewHero: FC<Props> = ({
  overview,
  isLoading,
  range,
  days,
  setRange,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { formatDate } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const h = overview?.health;

  const rangeSelect = (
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
  );

  return (
    <Container className="relative overflow-hidden px-6 py-5 max-sm:px-4">
      <Dither tone="blue" width={360} height={132} className="max-md:hidden" />
      <Dither tone="blue" width={160} height={40} className="md:hidden" />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-y-1">
          <div className="flex items-center justify-between gap-x-2">
            <Text size="small" className="text-ui-fg-subtle">
              {overview &&
                t(`marketing.overview.hero.${isPhone ? "since" : "eyebrow"}`, {
                  date: formatDate(new Date(overview.since), "d MMM"),
                })}
            </Text>
            {isPhone && (
              <div className="flex items-center gap-x-1.5">
                {rangeSelect}
                <Can I="create" a="MARKETING">
                  <IconButton size="small" asChild>
                    <Link to="custom" aria-label={t("marketing.sends.create")}>
                      <Plus />
                    </Link>
                  </IconButton>
                </Can>
                <Can I="update" a="MARKETING">
                  <ActionMenu
                    groups={[
                      {
                        actions: [
                          {
                            icon: <CogSixTooth />,
                            label: t("marketing.settings.title"),
                            to: "settings",
                          },
                        ],
                      },
                    ]}
                  />
                </Can>
              </div>
            )}
          </div>
          {isLoading || !overview || !h ? (
            <>
              <Skeleton className="h-8 w-64" />
              <Skeleton className="my-1 h-4 w-full max-w-md" />
            </>
          ) : (
            <>
              <Heading level="h1" className="animate-text-rise text-2xl">
                {t("marketing.overview.hero.title", {
                  count: overview.todoTotal.count,
                  value: f.number(overview.todoTotal.count),
                })}
              </Heading>
              <Text
                data-testid="overview-summary"
                className="text-ui-fg-subtle animate-text-rise-late max-w-xl"
              >
                {overview.todoTotal.excluded > 0 && (
                  <>
                    <Trans
                      i18nKey="marketing.overview.hero.excluded"
                      values={{ value: f.number(overview.todoTotal.excluded) }}
                      components={{ b: strong }}
                    />{" "}
                  </>
                )}
                {h.sent > 0 && h.replyRate !== null ? (
                  <Trans
                    i18nKey="marketing.overview.hero.results"
                    values={{
                      days,
                      rate: f.percent(h.replyRate),
                      orders: f.number(h.orders),
                    }}
                    components={{ b: strong }}
                  />
                ) : (
                  t("marketing.overview.hero.noSends", { days })
                )}
              </Text>
              <div className="mt-3 max-w-xl">
                <OverviewStageBar stages={overview.stages} />
              </div>
            </>
          )}
        </div>
        {!isPhone && (
          <div className="flex w-full shrink-0 flex-col gap-y-3 lg:max-w-md lg:items-end">
            <div className="flex items-center gap-x-2">
              {rangeSelect}
              <Can I="update" a="MARKETING">
                <Button size="small" variant="secondary" asChild>
                  <Link to="settings">
                    <CogSixTooth />
                    {t("marketing.settings.title")}
                  </Link>
                </Button>
              </Can>
              <Can I="create" a="MARKETING">
                <Button size="small" variant="secondary" asChild>
                  <Link to="custom">
                    <Plus />
                    {t("marketing.sends.create")}
                  </Link>
                </Button>
              </Can>
            </div>
            {overview && <OverviewDoFirst todos={overview.todos} />}
          </div>
        )}
      </div>
    </Container>
  );
};
