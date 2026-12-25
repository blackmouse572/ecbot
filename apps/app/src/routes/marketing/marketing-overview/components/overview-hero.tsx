import { Dither } from "@/components/common/dither/dither";
import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useDate } from "@/hooks/use-date";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { CogSixTooth, Plus } from "@medusajs/icons";
import { Container, Heading, Skeleton, Text } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import { ActionMenu } from "@repo/ui/common-components";
import { IconCircleCheckFilled } from "@tabler/icons-react";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { useOverviewJobs } from "../use-overview-jobs";
import { OverviewJobRow } from "./overview-job-row";

type Props = {
  overview?: MarketingOverviewResponseDto;
  days: number;
};

const strong = <span className="text-ui-fg-base font-medium tabular-nums" />;

/**
 * The top of Tổng quan tiếp thị: how many jobs this week, one sentence on
 * what the sends brought, then the jobs, each with one button. Tạo chiến
 * dịch and Cài đặt gửi tin wait in ⋯, so the jobs are the only buttons.
 */
export const OverviewHero: FC<Props> = ({ overview, days }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { formatDate } = useDate();
  const ability = useAbility();
  const { jobs, scheduled, isLoading } = useOverviewJobs(overview);
  const h = overview?.health;

  const menu = [
    ...(ability.can("create", "MARKETING")
      ? [{ icon: <Plus />, label: t("marketing.sends.create"), to: "custom" }]
      : []),
    ...(ability.can("update", "MARKETING")
      ? [
          {
            icon: <CogSixTooth />,
            label: t("marketing.settings.title"),
            to: "settings",
          },
        ]
      : []),
  ];

  return (
    <Container className="relative isolate px-6 py-5 max-sm:px-4">
      <Dither tone="blue" rx={440} ry={170} className="max-md:hidden" />
      <Dither tone="blue" rx={190} ry={46} className="md:hidden" />
      <div className="flex items-start justify-between gap-x-4">
        <div className="flex min-w-0 flex-col gap-y-1">
          <Text size="small" className="text-ui-fg-subtle">
            {t("marketing.overview.hero.eyebrow", {
              date: formatDate(new Date(), "EEEE dd/MM"),
            })}
          </Text>
          {isLoading || !h ? (
            <>
              <Skeleton className="h-8 w-64" />
              <Skeleton className="my-1 h-4 w-full max-w-md" />
            </>
          ) : (
            <>
              <Heading level="h1" className="animate-text-rise text-2xl">
                {jobs.length
                  ? t("marketing.overview.hero.title", { count: jobs.length })
                  : t("marketing.overview.hero.done")}
              </Heading>
              <Text
                data-testid="overview-summary"
                className="text-ui-fg-subtle animate-text-rise-late max-w-xl"
              >
                {h.sent > 0 ? (
                  <Trans
                    i18nKey="marketing.overview.hero.results"
                    values={{
                      days,
                      replied: f.number(h.replied),
                      orders: f.number(h.orders),
                    }}
                    components={{ b: strong }}
                  />
                ) : (
                  t("marketing.overview.hero.noSends", { days })
                )}
              </Text>
            </>
          )}
        </div>
        {menu.length > 0 && <ActionMenu groups={[{ actions: menu }]} />}
      </div>
      {!isLoading && (jobs.length > 0 || scheduled > 0) && (
        <ol className="divide-ui-border-base mt-4 flex flex-col divide-y border-t">
          {jobs.map((job, index) => (
            <OverviewJobRow
              key={job.kind === "send" ? job.key : job.kind}
              job={job}
              index={index}
            />
          ))}
          {scheduled > 0 && (
            <li className="flex items-center gap-x-4 py-4">
              <IconCircleCheckFilled
                aria-hidden
                className="text-ui-tag-green-icon size-6 shrink-0"
              />
              <Text size="small" className="text-ui-fg-subtle">
                {t("marketing.overview.jobs.scheduled", { count: scheduled })}
              </Text>
            </li>
          )}
        </ol>
      )}
    </Container>
  );
};
