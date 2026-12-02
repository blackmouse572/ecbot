import { createSelectColumn } from "@/components/table/columns";
import { DateCell } from "@/components/table/table-cells/common/date-cell";
import { _DataTable, type Filter } from "@/components/table/data-table";
import {
  useBatchSetMarketingSendsActive,
  useMarketingSends,
  type MarketingSendListResponseDto,
} from "@/hooks/api/marketing-sends";
import { useBatchResultToast } from "@/hooks/use-batch-result-toast";
import { useDataTable } from "@/hooks/use-data-table";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Container, Heading, StatusBadge, Tabs, usePrompt } from "@medusajs/ui";
import { useQueryParams } from "@repo/ui/hooks";
import {
  createColumnHelper,
  type RowSelectionState,
} from "@tanstack/react-table";
import { useMemo, useRef, useState } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Outlet, useNavigate, useSearchParams } from "react-router-dom";
import { useStageLabel } from "../components/stage-label";
import { StageTag } from "../components/stage-tag";
import {
  MARKETING_SEND_MODES,
  MARKETING_SEND_STATUS_COLOR,
  MARKETING_SENDS_PAGE_SIZE,
  MARKETING_SENDS_QUERY_PARAMS,
  TODO_STAGE,
} from "../constants";
import { copySendPath, rate, sendStatus } from "../utils";

const columnHelper = createColumnHelper<MarketingSendListResponseDto>();

// SAFETY: the sort menu only writes its key into ?order=, which the API
// reads. Results like "sent" are API sort fields that live under row.stats.
const apiSortKey = (key: string) => key as keyof MarketingSendListResponseDto;

/** The sort menu writes "name" or "-name"; the API takes field + direction. */
const toOrder = (order?: string) =>
  order
    ? {
        orderBy: order.replace(/^-/, ""),
        orderDirection: order.startsWith("-")
          ? ("DESC" as const)
          : ("ASC" as const),
      }
    : {};

/** Đã gửi: every send and auto-send, and how customers answered. */
export const MarketingSendList = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const raw = useQueryParams(MARKETING_SENDS_QUERY_PARAMS);
  const [, setSearchParams] = useSearchParams();

  const { sends, count, isLoading, isError, error } = useMarketingSends(
    workspaceSlug,
    {
      perPage: MARKETING_SENDS_PAGE_SIZE,
      page: raw.page ? Number(raw.page) : 1,
      search: raw.search || undefined,
      // On/off only means something for an auto-send.
      mode: raw.active ? "AUTO" : raw.mode || undefined,
      preset: raw.preset || undefined,
      active: raw.active || undefined,
      ...toOrder(raw.order),
    },
  );

  const columns = useColumns();
  const filters = useFilters();
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const { table } = useDataTable({
    data: sends,
    columns,
    count,
    enablePagination: true,
    pageSize: MARKETING_SENDS_PAGE_SIZE,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    rowSelection: { state: rowSelection, updater: setRowSelection },
  });
  // Ticks outlive the page and tab they were made on, so every row seen
  // stays known: a cache filled while rendering, the same rows each time.
  const seen = useRef(new Map<string, MarketingSendListResponseDto>());
  sends.forEach((send) => seen.current.set(send.id, send));
  const ticked = Object.keys(rowSelection).flatMap((id) => {
    const send = seen.current.get(id);

    return rowSelection[id] && send ? [send] : [];
  });
  // Only an auto-send can be turned off or back on: offer Tắt only when a
  // ticked one is on, Bật lại only when one is off.
  const auto = ticked.filter((send) => send.mode === "AUTO");
  const commands = useCommands(workspaceSlug, setRowSelection, {
    turnOff: auto.some((send) => send.active),
    turnOn: auto.some((send) => !send.active),
    duplicate: ticked.length === 1,
    seen: seen.current,
  });

  if (isError) {
    throw error;
  }

  const selectTab = (tab: string) =>
    setSearchParams((params) => {
      params.delete("page");
      if (tab === "all") params.delete("mode");
      else params.set("mode", tab);
      return params;
    });

  return (
    <div className="flex flex-col gap-y-3">
      <Helmet>
        <title>{t("marketing.sends.title")} - Ecbot</title>
      </Helmet>
      <Container className="divide-y p-0">
        <div className="flex flex-col gap-y-4 px-6 py-4">
          <Heading level="h1">{t("marketing.sends.title")}</Heading>
          <Tabs value={raw.mode || "all"} onValueChange={selectTab}>
            <Tabs.List>
              {["all", ...MARKETING_SEND_MODES].map((tab) => (
                <Tabs.Trigger key={tab} value={tab}>
                  {t(`marketing.sends.tabs.${tab}`)}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </Tabs>
        </div>
        <_DataTable
          table={table}
          commands={commands}
          columns={columns}
          count={count}
          pageSize={MARKETING_SENDS_PAGE_SIZE}
          search
          pagination
          isLoading={isLoading}
          queryObject={raw}
          filters={filters}
          orderBy={[
            { key: "name", label: t("fields.name") },
            { key: "createdAt", label: t("fields.createdAt") },
            {
              key: apiSortKey("sent"),
              label: t("marketing.sends.columns.sent"),
            },
            {
              key: apiSortKey("replyRate"),
              label: t("marketing.sends.columns.replied"),
            },
            {
              key: apiSortKey("lastSentAt"),
              label: t("marketing.sends.columns.lastSentAt"),
            },
          ]}
          navigateTo={(row) => row.original.id}
          noRecords={{
            title: t("marketing.sends.noRecordsTitle"),
            message: t("marketing.sends.noRecordsMessage"),
            action: {
              to: `/${workspaceSlug}/${ROUTES.Marketing}`,
              label: t("marketing.sends.openOverview"),
            },
          }}
        />
      </Container>
      <Outlet />
    </div>
  );
};

// Bulk actions shown in the command bar once sends are ticked.
const useCommands = (
  workspace: string,
  setRowSelection: (selection: RowSelectionState) => void,
  offer: {
    turnOff: boolean;
    turnOn: boolean;
    duplicate: boolean;
    seen: Map<string, MarketingSendListResponseDto>;
  },
) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const prompt = usePrompt();
  const notifyBatchResult = useBatchResultToast();
  const { mutateAsync } = useBatchSetMarketingSendsActive(workspace);

  return useMemo(() => {
    const autoIds = (selection: Record<string, boolean>) =>
      Object.keys(selection).filter(
        (id) => offer.seen.get(id)?.mode === "AUTO",
      );

    const setActive = async (ids: string[], active: boolean) => {
      notifyBatchResult(await mutateAsync({ ids, active }));
      setRowSelection({});
    };

    const turnOff = {
      label: t("marketing.sends.batch.turnOff.label"),
      shortcut: "s",
      action: async (selection: Record<string, boolean>) => {
        const ids = autoIds(selection);
        const confirmed = await prompt({
          title: t("marketing.sends.batch.turnOff.title", {
            count: ids.length,
          }),
          description: t("marketing.sends.batch.turnOff.description"),
          confirmText: t("marketing.sends.batch.turnOff.label"),
          cancelText: t("actions.cancel"),
        });

        if (confirmed) await setActive(ids, false);
      },
    };
    const turnOn = {
      label: t("marketing.sends.batch.turnOn.label"),
      shortcut: "a",
      action: (selection: Record<string, boolean>) =>
        setActive(autoIds(selection), true),
    };
    const duplicate = {
      label: t("marketing.sends.duplicate.action"),
      shortcut: "d",
      disabled: !offer.duplicate,
      title: offer.duplicate ? undefined : t("marketing.sends.duplicate.one"),
      action: async (selection: Record<string, boolean>) => {
        navigate(copySendPath(workspace, Object.keys(selection)[0]));
      },
    };

    return [
      duplicate,
      ...(offer.turnOff ? [turnOff] : []),
      ...(offer.turnOn ? [turnOn] : []),
    ];
  }, [
    t,
    navigate,
    workspace,
    prompt,
    notifyBatchResult,
    mutateAsync,
    setRowSelection,
    offer.turnOff,
    offer.turnOn,
    offer.duplicate,
    offer.seen,
  ]);
};

/** Giai đoạn and Trạng thái facets above the table. */
const useFilters = (): Filter[] => {
  const { t } = useTranslation();
  const stageLabel = useStageLabel();

  return useMemo<Filter[]>(
    () => [
      {
        key: "preset",
        label: t("marketing.sends.columns.stage"),
        type: "select",
        multiple: true,
        options: Object.entries(TODO_STAGE).map(([value, stage]) => ({
          value,
          label: stageLabel(stage),
        })),
      },
      {
        key: "active",
        label: t("fields.status"),
        type: "select",
        options: [
          { value: "true", label: t("marketing.sends.status.ACTIVE") },
          { value: "false", label: t("marketing.sends.status.OFF") },
        ],
      },
    ],
    [t, stageLabel],
  );
};

const useColumns = () => {
  const { t, i18n } = useTranslation();
  const number = useMemo(
    () => new Intl.NumberFormat(i18n.language),
    [i18n.language],
  );
  const percent = useMemo(
    () =>
      new Intl.NumberFormat(i18n.language, {
        style: "percent",
        maximumFractionDigits: 1,
      }),
    [i18n.language],
  );

  return useMemo(() => {
    const right = (text: string) => (
      <div className="txt-compact-small flex w-full justify-end tabular-nums">
        {text}
      </div>
    );

    return [
      createSelectColumn<MarketingSendListResponseDto>(),
      columnHelper.display({
        id: "name",
        header: () => t("marketing.sends.columns.name"),
        cell: ({ row }) => (
          <span className="txt-compact-small-plus truncate">
            {row.original.name}
          </span>
        ),
      }),
      columnHelper.display({
        id: "stage",
        header: () => t("marketing.sends.columns.stage"),
        cell: ({ row }) =>
          row.original.preset && (
            <StageTag stage={TODO_STAGE[row.original.preset]} />
          ),
      }),
      columnHelper.display({
        id: "mode",
        header: () => t("marketing.sends.columns.mode"),
        cell: ({ row }) => {
          const status = sendStatus(row.original);
          return (
            <StatusBadge
              color={MARKETING_SEND_STATUS_COLOR[status]}
              className="whitespace-nowrap"
            >
              {t(`marketing.sends.status.${status}`)}
            </StatusBadge>
          );
        },
      }),
      columnHelper.display({
        id: "sent",
        header: () => right(t("marketing.sends.columns.sent")),
        cell: ({ row }) => right(number.format(row.original.stats.sent)),
      }),
      columnHelper.display({
        id: "replied",
        header: () => right(t("marketing.sends.columns.replied")),
        cell: ({ row }) => {
          const { replied, sent } = row.original.stats;
          return right(percent.format(rate(replied, sent)));
        },
      }),
      columnHelper.display({
        id: "ordered",
        header: () => right(t("marketing.sends.columns.ordered")),
        cell: ({ row }) => right(number.format(row.original.stats.ordered)),
      }),
      columnHelper.display({
        id: "lastSentAt",
        header: () => t("marketing.sends.columns.lastSentAt"),
        cell: ({ row }) => <DateCell date={row.original.stats.lastSentAt} />,
      }),
    ];
  }, [t, number, percent]);
};
