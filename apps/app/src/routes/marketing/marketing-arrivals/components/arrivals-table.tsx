import { ArrivalIcon } from "@/components/customer-arrival/arrival-icon";
import { arrivalSourceParam } from "@/components/customer-arrival/arrival-source-param";
import {
  ARRIVAL_KIND_STYLE,
  ARRIVAL_KINDS,
  type ArrivalKind,
} from "@/components/customer-arrival/constants";
import { useArrivalText } from "@/components/customer-arrival/use-arrival-text";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { _DataTable } from "@/components/table/data-table";
import { DataTableOrderBy } from "@/components/table/data-table/data-table-order-by";
import { DataTableSearch } from "@/components/table/data-table/data-table-search";
import type { CustomerArrivalReportRowResponseDto } from "@/hooks/api/customer-arrivals";
import { useDataTable } from "@/hooks/use-data-table";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { ROUTES } from "@/routes/constants";
import { Container, Text, clx } from "@medusajs/ui";
import { useQueryParams } from "@repo/ui/hooks";
import { createColumnHelper } from "@tanstack/react-table";
import { type FC, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";

type Row = CustomerArrivalReportRowResponseDto;

type Props = { rows: Row[]; isLoading: boolean };

const PAGE_SIZE = 100;
const SORT_KEYS = [
  "newCustomers",
  "conversations",
  "purchased",
  "lastAt",
] as const;

const columnHelper = createColumnHelper<Row>();

/**
 * Every ad, page, post and code that brought a customer in the range. Kind
 * chips filter it (tap the picked one again to clear), search matches the
 * name and the sort button orders it, all in the browser over the report's
 * rows (its top 500 sources by new customers). A row opens Khách hàng filtered to that source.
 */
export const ArrivalsTable: FC<Props> = ({ rows, isLoading }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const text = useArrivalText();
  const raw = useQueryParams(["kind", "search", "order"]);
  const [, setSearchParams] = useSearchParams();
  const columns = useColumns();

  const picked = ARRIVAL_KINDS.find((kind) => kind === raw.kind);
  const shown = useMemo(() => {
    const search = raw.search?.toLocaleLowerCase();
    const key = SORT_KEYS.find((k) => raw.order?.replace(/^-/, "") === k);
    const asc = !!raw.order && !raw.order.startsWith("-");
    const sorted = rows.filter(
      (row) =>
        (!picked || row.kind === picked) &&
        (!search ||
          `${text(row).title} ${text(row).kind}`
            .toLocaleLowerCase()
            .includes(search)),
    );
    if (key) {
      const value = (row: Row) =>
        key === "lastAt" ? new Date(row.lastAt).getTime() : row[key];
      sorted.sort((a, b) => (asc ? 1 : -1) * (value(a) - value(b)));
    }
    return sorted;
  }, [rows, picked, raw.search, raw.order, text]);

  const counts = useMemo(() => {
    const byKind = new Map<ArrivalKind, number>();
    for (const row of rows)
      byKind.set(row.kind, (byKind.get(row.kind) ?? 0) + 1);
    return byKind;
  }, [rows]);

  const pick = (kind: ArrivalKind) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (picked === kind) next.delete("kind");
        else next.set("kind", kind);
        return next;
      },
      { replace: true },
    );

  const { table } = useDataTable({
    data: shown,
    columns,
    count: shown.length,
    pageSize: PAGE_SIZE,
    getRowId: (row) => `${row.kind}:${row.key}`,
  });

  return (
    <Container className="divide-y p-0">
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 max-sm:px-4">
          <div
            role="group"
            aria-label={t("customerArrival.report.kinds")}
            className="flex min-w-0 flex-wrap gap-2"
          >
            {ARRIVAL_KINDS.filter((kind) => counts.has(kind)).map((kind) => {
              const { icon: Icon, className } = ARRIVAL_KIND_STYLE[kind];
              const active = picked === kind;

              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={active}
                  onClick={() => pick(kind)}
                  className={clx(
                    "txt-compact-small-plus transition-fg flex items-center gap-x-1.5 rounded-full px-2.5 py-1 outline-none",
                    "focus-visible:shadow-borders-focus",
                    active
                      ? "bg-ui-bg-base shadow-borders-interactive-with-active text-ui-fg-base"
                      : "shadow-buttons-neutral bg-ui-button-neutral text-ui-fg-subtle hover:bg-ui-button-neutral-hover",
                  )}
                >
                  <Icon size={14} stroke={1.75} className={className} />
                  {t(`customerArrival.kind.${kind}`)}
                  <span className="text-ui-fg-muted tabular-nums">
                    {counts.get(kind)}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-x-2 max-sm:w-full max-sm:[&>div:first-child]:flex-1">
            <div className="[&_input]:w-full">
              <DataTableSearch />
            </div>
            <DataTableOrderBy
              keys={SORT_KEYS.map((key) => ({
                key,
                label: t(`customerArrival.report.columns.${key}`),
              }))}
            />
          </div>
        </div>
      )}
      <_DataTable
        table={table}
        columns={columns}
        count={shown.length}
        pageSize={PAGE_SIZE}
        isLoading={isLoading}
        queryObject={raw}
        navigateTo={(row) =>
          `/${workspaceSlug}/${ROUTES.Customers}?arrivalSource=${encodeURIComponent(
            arrivalSourceParam(row.original),
          )}`
        }
        renderCard={(row) => <ArrivalsCard row={row.original} />}
        noRecords={{
          title: t("customerArrival.report.noRecordsTitle"),
          message: t("customerArrival.report.empty"),
        }}
      />
    </Container>
  );
};

/** Nguồn: the icon or ad picture, its name, its kind. */
const SourceCell: FC<{ row: Row; className?: string }> = ({
  row,
  className,
}) => {
  const words = useArrivalText()(row);

  return (
    <div className={clx("flex min-w-0 items-center gap-x-3", className)}>
      <ArrivalIcon kind={row.kind} photoUrl={row.detail.photoUrl} />
      <div className="flex min-w-0 flex-col">
        <Text
          size="small"
          weight="plus"
          leading="compact"
          className="truncate"
          title={words.title}
        >
          {words.title}
        </Text>
        <Text
          size="small"
          leading="compact"
          className="text-ui-fg-subtle truncate"
        >
          {words.kind}
        </Text>
      </div>
    </div>
  );
};

/** On a phone: the source, then its new customers and buyers. */
const ArrivalsCard: FC<{ row: Row }> = ({ row }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();

  return (
    <div className="flex items-center justify-between gap-x-3">
      <SourceCell row={row} />
      <div className="txt-compact-xsmall text-ui-fg-subtle flex shrink-0 flex-col items-end gap-y-0.5 tabular-nums">
        <span>
          {t("customerArrival.report.cardNew", {
            value: f.number(row.newCustomers),
          })}
        </span>
        <span>
          {t("customerArrival.report.cardBought", {
            value: f.number(row.purchased),
          })}
        </span>
      </div>
    </div>
  );
};

const useColumns = () => {
  const { t, i18n } = useTranslation();
  const { getShortDate } = useDate();
  const number = useMemo(
    () => new Intl.NumberFormat(i18n.language),
    [i18n.language],
  );

  return useMemo(
    () => [
      columnHelper.display({
        id: "source",
        header: () => t("customerArrival.report.columns.source"),
        cell: ({ row }) => <SourceCell row={row.original} className="py-2" />,
      }),
      columnHelper.display({
        id: "platforms",
        header: () => t("customerArrival.report.columns.platforms"),
        cell: ({ row }) => (
          <div className="flex items-center gap-x-1.5">
            {row.original.platforms.map((type) => (
              <PlatformIcon key={type} type={type} />
            ))}
          </div>
        ),
      }),
      ...(["newCustomers", "conversations", "purchased"] as const).map((key) =>
        columnHelper.display({
          id: key,
          header: () => (
            <div className="flex w-full justify-end">
              {t(`customerArrival.report.columns.${key}`)}
            </div>
          ),
          cell: ({ row }) => (
            <div className="txt-compact-small flex w-full justify-end tabular-nums">
              {number.format(row.original[key])}
            </div>
          ),
        }),
      ),
      columnHelper.display({
        id: "lastAt",
        header: () => (
          <div className="flex w-full justify-end">
            {t("customerArrival.report.columns.lastAt")}
          </div>
        ),
        cell: ({ row }) => (
          <div className="txt-compact-small text-ui-fg-subtle flex w-full justify-end tabular-nums">
            {getShortDate(row.original.lastAt)}
          </div>
        ),
      }),
    ],
    [t, number, getShortDate],
  );
};
