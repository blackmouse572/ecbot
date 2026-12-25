import { ArrivalIcon } from "@/components/customer-arrival/arrival-icon";
import { arrivalSourceParam } from "@/components/customer-arrival/arrival-source-param";
import { ARRIVAL_KIND_STYLE } from "@/components/customer-arrival/constants";
import { useArrivalText } from "@/components/customer-arrival/use-arrival-text";
import { useCustomerArrivalReport } from "@/hooks/api/customer-arrivals";
import type { AnalyticsRange } from "@/hooks/api/workspace-analytics";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Sparkline } from "@/routes/dashboard/components/today-numbers/sparkline";
import { ROUTES } from "@/routes/constants";
import { Container, Heading, Skeleton, Text, clx } from "@medusajs/ui";
import { statChange } from "@repo/ui/charts";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

type Props = { range: AnalyticsRange; days: number };

const TOP = 3;

const Change: FC<{ value: number | null }> = ({ value }) => {
  const f = useAnalyticsFormat();
  if (!value) return null;
  return (
    <span
      className={clx(
        "txt-compact-xsmall tabular-nums",
        value > 0 ? "text-ui-tag-green-text" : "text-ui-tag-red-text",
      )}
    >
      {f.signed(value)}
    </span>
  );
};

/**
 * Khách đến từ on Tổng quan tiếp thị: new customers in the range by kind
 * against the range before, and the three sources that brought most, each
 * with its day-by-day line. A source opens Khách hàng filtered to it.
 */
export const OverviewArrivals: FC<Props> = ({ range, days }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const text = useArrivalText();
  const { workspaceSlug } = useWorkspaceParams();
  const { report, isLoading, isError } = useCustomerArrivalReport(range);

  const kinds = (report?.kinds ?? [])
    .filter((k) => k.newCustomers > 0)
    .sort((a, b) => b.newCustomers - a.newCustomers);
  const total = kinds.reduce((sum, k) => sum + k.newCustomers, 0);
  const previous = (report?.kinds ?? []).reduce(
    (sum, k) => sum + k.previousNewCustomers,
    0,
  );
  const max = kinds[0]?.newCustomers ?? 1;
  const top = (report?.rows ?? [])
    .filter((row) => row.newCustomers > 0)
    .slice(0, TOP);

  return (
    <Container data-testid="overview-arrivals" className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-3 px-6 py-4 max-sm:px-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
          <Heading level="h2">{t("customerArrival.report.navTitle")}</Heading>
          <Text size="small" className="text-ui-fg-subtle max-sm:hidden">
            {t("customerArrival.overview.subtitle", { days })}
          </Text>
        </div>
        <Link
          to="arrivals"
          className="txt-compact-small-plus text-ui-fg-interactive hover:text-ui-fg-interactive-hover shrink-0 rounded outline-none focus-visible:shadow-borders-focus"
        >
          {t("customerArrival.overview.all")}
        </Link>
      </div>
      {isLoading ? (
        <div className="px-6 py-4">
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError || !report || total === 0 ? (
        <Text size="small" className="text-ui-fg-subtle px-6 py-4 max-sm:px-4">
          {isError
            ? t("customerArrival.overview.loadFailed")
            : t("customerArrival.report.empty")}
        </Text>
      ) : (
        <div className="grid md:grid-cols-2 md:divide-x max-md:divide-y">
          <div className="flex flex-col gap-y-3 px-6 py-4 max-sm:px-4">
            <div className="flex items-baseline gap-x-2">
              <span className="text-ui-fg-base text-3xl font-medium tabular-nums">
                {f.number(total)}
              </span>
              <Text size="small" className="text-ui-fg-subtle">
                {t("customerArrival.overview.newCustomers", { count: total })}
              </Text>
              <Change value={statChange(total, previous)} />
            </div>
            <ul className="flex flex-col gap-y-2">
              {kinds.map((k) => {
                const {
                  icon: Icon,
                  className,
                  bar,
                } = ARRIVAL_KIND_STYLE[k.kind];
                return (
                  <li
                    key={k.kind}
                    className="grid grid-cols-[minmax(0,7rem)_1fr_2.5rem_2.5rem] items-center gap-x-3"
                  >
                    <span className="txt-compact-small flex min-w-0 items-center gap-x-2">
                      <Icon
                        size={14}
                        stroke={1.75}
                        className={clx("shrink-0", className)}
                      />
                      <span className="truncate">
                        {t(`customerArrival.kind.${k.kind}`)}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      className="bg-ui-bg-component h-1.5 overflow-hidden rounded-full"
                    >
                      <span
                        className={clx(
                          "animate-reveal block h-full rounded-full",
                          bar,
                        )}
                        style={{ width: `${(k.newCustomers / max) * 100}%` }}
                      />
                    </span>
                    <span className="txt-compact-small-plus text-right tabular-nums">
                      {f.number(k.newCustomers)}
                    </span>
                    <span className="text-right">
                      <Change
                        value={statChange(
                          k.newCustomers,
                          k.previousNewCustomers,
                        )}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex flex-col px-6 py-4 max-sm:px-4">
            <Text size="small" className="text-ui-fg-subtle mb-1">
              {t("customerArrival.overview.top")}
            </Text>
            <ul className="divide-y">
              {top.map((row) => {
                const words = text(row);
                return (
                  <li key={`${row.kind}:${row.key}`}>
                    <Link
                      to={`/${workspaceSlug}/${ROUTES.Customers}?arrivalSource=${encodeURIComponent(
                        arrivalSourceParam(row),
                      )}`}
                      className="hover:bg-ui-bg-subtle-hover -mx-2 grid grid-cols-[minmax(0,1fr)_4.5rem_auto_auto] items-center gap-x-4 rounded-md px-2 py-2.5 outline-none focus-visible:shadow-borders-focus"
                    >
                      <span className="flex min-w-0 items-center gap-x-3">
                        <ArrivalIcon
                          kind={row.kind}
                          photoUrl={row.detail.photoUrl}
                        />
                        <span className="flex min-w-0 flex-col">
                          <span className="txt-compact-small-plus truncate">
                            {words.title}
                          </span>
                          <span className="txt-compact-small text-ui-fg-subtle truncate">
                            {words.kind}
                          </span>
                        </span>
                      </span>
                      <Sparkline
                        values={row.trend}
                        className={clx(
                          "h-6",
                          ARRIVAL_KIND_STYLE[row.kind].className,
                        )}
                      />
                      <span className="flex min-w-12 flex-col whitespace-nowrap tabular-nums">
                        <span className="txt-compact-small-plus">
                          {f.number(row.newCustomers)}
                        </span>
                        <span className="txt-compact-xsmall text-ui-fg-subtle">
                          {t("customerArrival.overview.newShort")}
                        </span>
                      </span>
                      <span className="flex min-w-12 flex-col whitespace-nowrap tabular-nums">
                        <span className="txt-compact-small-plus">
                          {f.number(row.purchased)}
                        </span>
                        <span className="txt-compact-xsmall text-ui-fg-subtle">
                          {t("customerArrival.overview.boughtShort")}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}
    </Container>
  );
};
