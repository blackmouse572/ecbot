import { ARRIVAL_KIND_STYLE } from "@/components/customer-arrival/constants";
import { useArrivalText } from "@/components/customer-arrival/use-arrival-text";
import type { CustomerArrivalReportResponseDto } from "@/hooks/api/customer-arrivals";
import {
  ANALYTICS_RANGES,
  type AnalyticsRange,
} from "@/hooks/api/workspace-analytics";
import { useDate } from "@/hooks/use-date";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Container, Heading, Select, Skeleton, Text, clx } from "@medusajs/ui";
import { statChange } from "@repo/ui/charts";
import type { FC } from "react";
import { Trans, useTranslation } from "react-i18next";

type Props = {
  report?: CustomerArrivalReportResponseDto;
  range: AnalyticsRange;
  days: number;
  setRange: (range: AnalyticsRange) => void;
};

const strong = <span className="text-ui-fg-base font-medium tabular-nums" />;

/**
 * The top of Khách đến từ, laid out like Hôm nay: new customers in the range
 * and the kind that brought most, the source that brought most, then every
 * new customer as one bar split by kind with each kind's change.
 */
export const ArrivalsHero: FC<Props> = ({ report, range, days, setRange }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const { formatDate } = useDate();
  const text = useArrivalText();

  const kinds = (report?.kinds ?? [])
    .filter((k) => k.newCustomers > 0 || k.previousNewCustomers > 0)
    .sort((a, b) => b.newCustomers - a.newCustomers);
  const total = kinds.reduce((sum, k) => sum + k.newCustomers, 0);
  const topKind = kinds[0];
  // Rows come most new customers first.
  const topRow = report?.rows.find((row) => row.newCustomers > 0);

  return (
    <Container className="flex flex-col gap-y-1 px-6 py-5 max-sm:px-4">
      <div className="flex items-center justify-between gap-x-2">
        <Text size="small" className="text-ui-fg-subtle">
          {report &&
            t("customerArrival.report.eyebrow", {
              days,
              date: formatDate(new Date(report.from), "d MMM"),
            })}
        </Text>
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
      {!report ? (
        <>
          <Skeleton className="h-8 w-64" />
          <Skeleton className="my-1 h-4 w-full max-w-md" />
        </>
      ) : (
        <>
          <Heading level="h1" className="animate-text-rise text-2xl">
            {total === 0
              ? t("customerArrival.report.titleNone")
              : topKind && topKind.newCustomers < total
                ? t("customerArrival.report.titleTop", {
                    value: f.number(total),
                    top: f.number(topKind.newCustomers),
                    from: t(`customerArrival.report.from.${topKind.kind}`),
                  })
                : t("customerArrival.report.title", {
                    count: total,
                    value: f.number(total),
                  })}
          </Heading>
          <Text
            data-testid="arrivals-summary"
            className="text-ui-fg-subtle animate-text-rise-late max-w-xl"
          >
            {topRow ? (
              <Trans
                i18nKey="customerArrival.report.topSource"
                values={{
                  title: text(topRow).title,
                  customers: f.number(topRow.newCustomers),
                  bought: f.number(topRow.purchased),
                }}
                components={{ b: strong }}
              />
            ) : (
              t("customerArrival.report.empty")
            )}
          </Text>
          {total > 0 && (
            <div className="mt-3 flex max-w-xl flex-col gap-y-2">
              <div aria-hidden className="flex h-2 gap-0.5">
                {kinds
                  .filter((k) => k.newCustomers > 0)
                  .map((k) => (
                    <span
                      key={k.kind}
                      style={{ flexGrow: k.newCustomers }}
                      className={clx(
                        "animate-reveal rounded-sm",
                        ARRIVAL_KIND_STYLE[k.kind].bar,
                      )}
                    />
                  ))}
              </div>
              <ul className="flex flex-wrap gap-x-4 gap-y-1">
                {kinds.map((k) => {
                  const change = statChange(
                    k.newCustomers,
                    k.previousNewCustomers,
                  );
                  return (
                    <li
                      key={k.kind}
                      className="txt-compact-xsmall flex items-center gap-x-1.5 tabular-nums"
                    >
                      <span
                        aria-hidden
                        className={clx(
                          "size-2 rounded-sm",
                          ARRIVAL_KIND_STYLE[k.kind].bar,
                        )}
                      />
                      <span className="text-ui-fg-subtle">
                        {t(`customerArrival.kind.${k.kind}`)}
                      </span>
                      <span className="text-ui-fg-base">
                        {f.number(k.newCustomers)}
                      </span>
                      {!!change && (
                        <span
                          className={
                            change > 0
                              ? "text-ui-tag-green-text"
                              : "text-ui-tag-red-text"
                          }
                        >
                          {f.signed(change)}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </>
      )}
    </Container>
  );
};
