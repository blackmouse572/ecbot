import { _DataTable } from "@/components/table/data-table";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import {
  useProductGroups,
  type ProductGroupGetResponseDto,
} from "@/hooks/api/product-groups";
import { useDataTable } from "@/hooks/use-data-table";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ArrowUpTray, PlusMini } from "@medusajs/icons";
import { Button, Container, Heading, Text } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import { useQueryParams } from "@repo/ui/hooks";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Link, Outlet } from "react-router-dom";
import { ORDER_CONSTANTS, PRODUCT_GROUP_QUERY_PARAMS } from "../constants";
import { CycleCell } from "./cycle-cell";
import { ProductGroupCard } from "./product-group-card";
import { ProductGroupRowActions } from "./product-group-row-actions";

const columnHelper = createColumnHelper<ProductGroupGetResponseDto>();

/**
 * Nhóm hàng (frame 15c): the product groups, the repurchase cycle each one
 * uses and its purchases. Ecbot records purchases, it does not take orders.
 */
export const ProductGroupList = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const raw = useQueryParams(PRODUCT_GROUP_QUERY_PARAMS);

  const { visible } = useUndoableDelete();
  const {
    groups: allGroups,
    count,
    isLoading,
    isError,
    error,
  } = useProductGroups(workspaceSlug, {
    perPage: ORDER_CONSTANTS.PAGE_SIZE,
    page: raw.page ? Number(raw.page) : 1,
    search: raw.search || undefined,
    // The order and customer counts are opt-in; only this tab shows them.
    withStats: true,
  });

  const { columns, number } = useColumns();
  const isPhone = useMediaQuery(PHONE_QUERY);

  const { table } = useDataTable({
    data: visible(allGroups),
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
    <div className="flex flex-col gap-y-3">
      <Helmet>
        <title>{t("orders.groups.title")} - Ecbot</title>
      </Helmet>
      <Container className="divide-y p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 px-6 py-4">
          <div className="min-w-0">
            <Heading level="h1">{t("orders.groups.title")}</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {t("orders.groups.description")}
            </Text>
          </div>
          <div className="flex items-center gap-x-2">
            {!isPhone && (
              <Button size="small" variant="secondary" asChild>
                <Link to="import">
                  <ArrowUpTray />
                  {t("orders.import.open")}
                </Link>
              </Button>
            )}
            <Button size="small" asChild>
              <Link to="create">
                <PlusMini />
                {t("orders.groups.create")}
              </Link>
            </Button>
            {/* On a phone the second action waits in ⋯. */}
            {isPhone && (
              <ActionMenu
                groups={[
                  {
                    actions: [
                      {
                        icon: <ArrowUpTray />,
                        label: t("orders.import.open"),
                        to: "import",
                      },
                    ],
                  },
                ]}
              />
            )}
          </div>
        </div>
        <_DataTable
          table={table}
          columns={columns}
          count={count}
          pageSize={ORDER_CONSTANTS.PAGE_SIZE}
          search
          pagination
          isLoading={isLoading}
          queryObject={raw}
          renderCard={(row) => (
            <ProductGroupCard group={row.original} number={number} />
          )}
          noRecords={{
            title: t("orders.groups.noRecordsTitle"),
            message: t("orders.groups.noRecordsMessage"),
            action: { to: "create", label: t("orders.groups.create") },
          }}
        />
      </Container>
      <Outlet />
    </div>
  );
};

const useColumns = () => {
  const { t, i18n } = useTranslation();
  const number = useMemo(
    () => new Intl.NumberFormat(i18n.language),
    [i18n.language],
  );

  const columns = useMemo(
    () => [
      columnHelper.display({
        id: "name",
        header: () => t("orders.groups.columns.name"),
        cell: ({ row }) => (
          <span className="txt-compact-small-plus">{row.original.name}</span>
        ),
      }),
      columnHelper.display({
        id: "cycle",
        header: () => t("orders.groups.columns.cycle"),
        cell: ({ row }) => <CycleCell group={row.original} />,
      }),
      columnHelper.display({
        id: "confirmedOrders",
        header: () => (
          <span className="block text-right">
            {t("orders.groups.columns.orders")}
          </span>
        ),
        cell: ({ row }) => (
          <span className="txt-compact-small block text-right tabular-nums">
            {number.format(row.original.confirmedOrders ?? 0)}
          </span>
        ),
      }),
      columnHelper.display({
        id: "customers",
        header: () => (
          <span className="block text-right">
            {t("orders.groups.columns.customers")}
          </span>
        ),
        cell: ({ row }) => (
          <span className="txt-compact-small block text-right tabular-nums">
            {number.format(row.original.customers ?? 0)}
          </span>
        ),
      }),
      columnHelper.display({
        id: "actions",
        cell: ({ row }) => <ProductGroupRowActions group={row.original} />,
      }),
    ],
    [t, number],
  );

  return { columns, number };
};
