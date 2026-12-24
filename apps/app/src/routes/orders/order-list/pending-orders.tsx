import { _DataTable } from "@/components/table/data-table";
import { useOrders, type OrderGetResponseDto } from "@/hooks/api/orders";
import { useDataTable } from "@/hooks/use-data-table";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { CustomerNameCell } from "@/routes/customers/customer-list/components/customer-list-table/components/customer-name-cell";
import { Text } from "@medusajs/ui";
import { createColumnHelper, type Row } from "@tanstack/react-table";
import { useQueryParams } from "@repo/ui/hooks";
import { useEffect, useMemo, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { ConversationLink } from "../components/conversation-link";
import { OrderAmount } from "../components/order-amount";
import { OrderItemsCell } from "../components/order-items-cell";
import { PendingOrderActions } from "../components/pending-order-actions";
import { PendingOrderBadge } from "../components/pending-order-badge";
import { ORDER_CONSTANTS } from "../constants";
import { OrderCard } from "./order-card";

const columnHelper = createColumnHelper<OrderGetResponseDto>();

type Props = {
  /** The page's query string, kept when an order opens and closes. */
  search: string;
};

/**
 * Chờ chốt (frame 16b): orders the bot or staff wrote down and nobody has
 * closed yet, then Ecbot's guesses from conversations ("Có thể đã mua").
 * Each list pages on its own, so no order is out of reach.
 */
export const PendingOrders: FC<Props> = ({ search }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const raw = useQueryParams(["page", "maybe_page"]);
  const query = {
    status: "PENDING",
    perPage: ORDER_CONSTANTS.PAGE_SIZE,
    orderBy: "orderedAt",
    orderDirection: "DESC",
  } as const;

  const waiting = useOrders(workspaceSlug, {
    ...query,
    page: raw.page ? Number(raw.page) : 1,
    source: "BOT,MANUAL,IMPORT",
  });

  const guesses = useOrders(workspaceSlug, {
    ...query,
    page: raw.maybe_page ? Number(raw.maybe_page) : 1,
    source: "CHAT",
  });

  const size = ORDER_CONSTANTS.PAGE_SIZE;
  const shared = waiting.count <= size && guesses.count <= size;
  // A page left in the URL from when a list was longer would load an empty
  // page into the shared table, which has no pager: start both from page 1.
  const stalePage =
    shared &&
    !waiting.isLoading &&
    !guesses.isLoading &&
    (Number(raw.page) > 1 || Number(raw.maybe_page) > 1);
  const [, setSearchParams] = useSearchParams();

  useEffect(() => {
    if (!stalePage) return;

    setSearchParams(
      (params) => {
        params.delete("page");
        params.delete("maybe_page");

        return params;
      },
      { replace: true },
    );
  }, [stalePage, setSearchParams]);

  if (waiting.isError) throw waiting.error;

  if (guesses.isError) throw guesses.error;

  const noRecords = {
    title: t("orders.list.pendingEmptyTitle"),
    message: t("orders.list.pendingEmptyMessage"),
  };
  const maybeLabel = (
    <Text size="small" weight="plus">
      {t("orders.pending.maybe")}
      <span className="text-ui-fg-subtle font-normal">
        {" "}
        · {t("orders.pending.maybeHint")}
      </span>
    </Text>
  );

  // While both lists fit on one page they share one table, the guesses under
  // a "Có thể đã mua" row, so their columns line up. Past a page, each list
  // pages on its own.
  if (shared) {
    return (
      <PendingTable
        list={{
          orders: [...waiting.orders, ...guesses.orders],
          count: waiting.count + guesses.count,
          isLoading: waiting.isLoading || guesses.isLoading,
        }}
        search={search}
        pageSize={size * 2}
        renderGroupHeader={(row, previous) =>
          isGuess(row) && !(previous && isGuess(previous)) ? maybeLabel : null
        }
        noRecords={noRecords}
      />
    );
  }

  return (
    <>
      {waiting.count > 0 && (
        <PendingTable list={waiting} search={search} noRecords={noRecords} />
      )}
      {guesses.count > 0 && (
        <>
          <div className="bg-ui-bg-subtle px-6 py-2.5">{maybeLabel}</div>
          <PendingTable list={guesses} search={search} prefix="maybe" />
        </>
      )}
    </>
  );
};

const isGuess = (row: Row<OrderGetResponseDto>) =>
  row.original.source === "CHAT";

type PendingTableProps = {
  list: Pick<ReturnType<typeof useOrders>, "orders" | "count" | "isLoading">;
  search: string;
  /** Namespaces this list's page in the URL, next to the other list's. */
  prefix?: string;
  /** Rows per page, when two lists share the table. */
  pageSize?: number;
  renderGroupHeader?: (
    row: Row<OrderGetResponseDto>,
    previous: Row<OrderGetResponseDto> | undefined,
  ) => ReactNode;
  noRecords?: { title: string; message: string };
};

const PendingTable: FC<PendingTableProps> = ({
  list,
  search,
  prefix,
  pageSize = ORDER_CONSTANTS.PAGE_SIZE,
  renderGroupHeader,
  noRecords,
}) => {
  const columns = useColumns();

  const { table } = useDataTable({
    data: list.orders,
    columns,
    count: list.count,
    enablePagination: true,
    pageSize,
    prefix,
    getRowId: (row) => row.id,
  });

  return (
    <_DataTable
      table={table}
      columns={columns}
      count={list.count}
      pageSize={pageSize}
      prefix={prefix}
      isLoading={list.isLoading}
      navigateTo={(row) => `${row.original.id}${search}`}
      renderCard={(row) => <OrderCard order={row.original} />}
      renderGroupHeader={renderGroupHeader}
      noRecords={noRecords}
    />
  );
};

const useColumns = () => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();

  return useMemo(
    () => [
      columnHelper.display({
        id: "customer",
        header: () => t("orders.columns.customer"),
        cell: ({ row }) => (
          <div className="max-w-52">
            <CustomerNameCell
              customer={{
                id: row.original.customerId,
                name: row.original.customerName,
                phone: row.original.phone || row.original.customerPhone,
                channels: [],
              }}
            />
          </div>
        ),
      }),
      columnHelper.display({
        id: "items",
        header: () => t("orders.columns.order"),
        cell: ({ row }) => (
          <div className="w-44">
            <OrderItemsCell order={row.original} />
          </div>
        ),
      }),
      columnHelper.display({
        id: "total",
        header: () => (
          <span className="block text-right">{t("orders.columns.total")}</span>
        ),
        cell: ({ row }) => (
          <OrderAmount order={row.original} className="ml-auto text-right" />
        ),
      }),
      columnHelper.display({
        id: "address",
        header: () => t("orders.columns.address"),
        cell: ({ row }) => (
          <Text
            size="small"
            className={
              row.original.address
                ? "line-clamp-2 w-40 whitespace-normal [overflow-wrap:anywhere]"
                : "text-ui-fg-muted whitespace-nowrap"
            }
          >
            {row.original.address || t("orders.list.none")}
          </Text>
        ),
      }),
      columnHelper.display({
        id: "source",
        header: () => t("orders.columns.source"),
        cell: ({ row }) => <PendingOrderBadge order={row.original} />,
      }),
      columnHelper.display({
        id: "conversation",
        header: () => (
          <span className="whitespace-nowrap">{t("orders.columns.chat")}</span>
        ),
        cell: ({ row }) => (
          <ConversationLink conversationId={row.original.conversationId} />
        ),
      }),
      columnHelper.display({
        id: "time",
        header: () => t("orders.columns.when"),
        cell: ({ row }) => (
          <Text size="small" className="text-ui-fg-subtle whitespace-nowrap">
            {getShortDate(row.original.orderedAt)}
          </Text>
        ),
      }),
      columnHelper.display({
        id: "actions",
        cell: ({ row }) => <PendingOrderActions order={row.original} />,
      }),
    ],
    [t, getShortDate],
  );
};
