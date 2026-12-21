import { _DataTable } from "@/components/table/data-table";
import { useOrders, type OrderGetResponseDto } from "@/hooks/api/orders";
import { useDataTable } from "@/hooks/use-data-table";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { CustomerNameCell } from "@/routes/customers/customer-list/components/customer-list-table/components/customer-name-cell";
import { Text } from "@medusajs/ui";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo, type FC } from "react";
import { useTranslation } from "react-i18next";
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
 */
export const PendingOrders: FC<Props> = ({ search }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const query = {
    status: "PENDING",
    perPage: ORDER_CONSTANTS.PENDING_PAGE_SIZE,
    orderBy: "orderedAt",
    orderDirection: "DESC",
  } as const;

  const waiting = useOrders(workspaceSlug, {
    ...query,
    source: "BOT,MANUAL,IMPORT",
  });

  const guesses = useOrders(workspaceSlug, { ...query, source: "CHAT" });

  const orders = useMemo(
    () => [...waiting.orders, ...guesses.orders],
    [waiting.orders, guesses.orders],
  );

  const count = orders.length;
  const columns = useColumns();

  const { table } = useDataTable({
    data: orders,
    columns,
    count,
    enablePagination: true,
    pageSize: ORDER_CONSTANTS.PENDING_PAGE_SIZE,
    getRowId: (row) => row.id,
  });

  if (waiting.isError) throw waiting.error;

  if (guesses.isError) throw guesses.error;

  return (
    <_DataTable
      table={table}
      columns={columns}
      count={count}
      pageSize={ORDER_CONSTANTS.PENDING_PAGE_SIZE}
      isLoading={waiting.isLoading || guesses.isLoading}
      navigateTo={(row) => `${row.original.id}${search}`}
      renderCard={(row) => <OrderCard order={row.original} />}
      renderGroupHeader={(row, previous) =>
        row.original.source === "CHAT" &&
        previous?.original.source !== "CHAT" ? (
          <Text size="small" weight="plus">
            {t("orders.pending.maybe")}
            <span className="text-ui-fg-subtle font-normal">
              {" "}
              · {t("orders.pending.maybeHint")}
            </span>
          </Text>
        ) : null
      }
      noRecords={{
        title: t("orders.list.pendingEmptyTitle"),
        message: t("orders.list.pendingEmptyMessage"),
      }}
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
          <CustomerNameCell
            customer={{
              name: row.original.customerName,
              phone: row.original.phone || row.original.customerPhone,
              channels: [],
            }}
          />
        ),
      }),
      columnHelper.display({
        id: "items",
        header: () => t("orders.columns.order"),
        cell: ({ row }) => <OrderItemsCell order={row.original} />,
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
                ? "line-clamp-2 whitespace-normal"
                : "text-ui-fg-muted"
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
          <span className="whitespace-nowrap">
            {t("orders.columns.conversation")}
          </span>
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
