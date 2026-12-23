import { _DataTable, type Filter } from "@/components/table/data-table";
import { useOrders, type OrderGetResponseDto } from "@/hooks/api/orders";
import { useProductGroups } from "@/hooks/api/product-groups";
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
import { OrderSourceLabel } from "../components/order-source-label";
import {
  ORDER_CONSTANTS,
  ORDER_DELIVERY_STATUSES,
  ORDER_SOURCES,
} from "../constants";
import { orderDay } from "../utils";
import { OrderCard } from "./order-card";
import { OrderDayHeader } from "./order-day-header";

const columnHelper = createColumnHelper<OrderGetResponseDto>();

type Props = {
  query: Record<string, string | undefined>;
  /** The page's query string, kept when an order opens and closes. */
  search: string;
};

/** Đã chốt (frame 16): confirmed orders, today first, grouped by day. */
export const ClosedOrders: FC<Props> = ({ query, search }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  const { orders, count, isLoading, isError, error } = useOrders(
    workspaceSlug,
    {
      status: "CONFIRMED",
      perPage: ORDER_CONSTANTS.PAGE_SIZE,
      page: query.page ? Number(query.page) : 1,
      search: query.search || undefined,
      orderedAt: query.orderedAt || undefined,
      deliveryStatus: query.deliveryStatus || undefined,
      source: query.source || undefined,
      productGroup: query.productGroup || undefined,
      orderBy: "orderedAt",
      orderDirection: "DESC",
    },
  );

  const columns = useColumns();
  const filters = useFilters();

  const { table } = useDataTable({
    data: orders,
    columns,
    count,
    enablePagination: true,
    pageSize: ORDER_CONSTANTS.PAGE_SIZE,
    getRowId: (row) => row.id,
  });

  if (isError) {
    throw error;
  }

  return (
    <_DataTable
      table={table}
      filters={filters}
      columns={columns}
      count={count}
      pageSize={ORDER_CONSTANTS.PAGE_SIZE}
      search
      pagination
      isLoading={isLoading}
      queryObject={{ ...query, tab: undefined }}
      navigateTo={(row) => `${row.original.id}${search}`}
      renderCard={(row) => <OrderCard order={row.original} />}
      renderGroupHeader={(row, previous) =>
        previous &&
        orderDay(previous.original.orderedAt) ===
          orderDay(row.original.orderedAt) ? null : (
          <OrderDayHeader order={row.original} orders={orders} />
        )
      }
      noRecords={{
        title: t("orders.list.closedEmptyTitle"),
        message: t("orders.list.closedEmptyMessage"),
      }}
    />
  );
};

const useColumns = () => {
  const { t } = useTranslation();
  const { formatDate } = useDate();

  return useMemo(
    () => [
      columnHelper.display({
        id: "customer",
        header: () => t("orders.columns.customer"),
        cell: ({ row }) => (
          <div className="max-w-60">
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
        header: () => t("orders.columns.items"),
        cell: ({ row }) => (
          <div className="w-72">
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
        id: "source",
        header: () => t("orders.columns.source"),
        cell: ({ row }) => <OrderSourceLabel source={row.original.source} />,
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
        header: () => (
          <span className="block text-right">{t("orders.columns.time")}</span>
        ),
        cell: ({ row }) => (
          <Text
            size="small"
            className="text-ui-fg-subtle ml-auto text-right tabular-nums"
          >
            {formatDate(new Date(row.original.orderedAt), "HH:mm")}
          </Text>
        ),
      }),
    ],
    [t, formatDate],
  );
};

const useFilters = (): Filter[] => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  const { groups } = useProductGroups(workspaceSlug, {
    perPage: ORDER_CONSTANTS.GROUP_PAGE_SIZE,
  });

  return useMemo(() => {
    const date: Filter = {
      key: "orderedAt",
      label: t("orders.filters.date"),
      type: "date",
    };

    return [
      date,
      {
        key: "deliveryStatus",
        label: t("orders.filters.delivery"),
        type: "select",
        options: ORDER_DELIVERY_STATUSES.map((status) => ({
          label: t(`orders.delivery.${status}`),
          value: status,
        })),
        multiple: false,
        searchable: false,
      },
      {
        key: "source",
        label: t("orders.columns.source"),
        type: "select",
        options: ORDER_SOURCES.map((source) => ({
          label: t(`orders.source.${source}`),
          value: source,
        })),
        multiple: false,
        searchable: false,
      },
      {
        key: "productGroup",
        label: t("orders.filters.group"),
        type: "select",
        options: groups.map((group) => ({
          label: group.name,
          value: group.id,
        })),
        multiple: false,
        searchable: true,
      },
    ] satisfies Filter[];
  }, [t, groups]);
};
