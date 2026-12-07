import { IconUsers } from "@tabler/icons-react";
import { _DataTable } from "@/components/table/data-table";
import { useCustomers } from "@/hooks/api";
import { useDataTable } from "@/hooks/use-data-table";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Container, Heading } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { CUSTOMER_LIST_PAGE_SIZE } from "../../../constants";
import { CustomerCard } from "./components/customer-card";
import {
  useCustomerRowTags,
  useCustomerTableColumns,
  useCustomerTableFilters,
  useCustomerTableQuery,
} from "./hooks";

export const CustomerListTable = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { searchParams, raw } = useCustomerTableQuery();

  const { customers, count, isLoading, isError, error } =
    useCustomers(searchParams);

  const columns = useCustomerTableColumns();
  const filters = useCustomerTableFilters();
  const rowTags = useCustomerRowTags();

  const { table } = useDataTable({
    data: customers,
    columns,
    count,
    enablePagination: true,
    pageSize: CUSTOMER_LIST_PAGE_SIZE,
    getRowId: (row) => row.id,
  });

  if (isError) throw error;

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("customers.title")}</Heading>
      </div>
      <_DataTable
        table={table}
        filters={filters}
        columns={columns}
        count={count}
        pageSize={CUSTOMER_LIST_PAGE_SIZE}
        search
        pagination
        isLoading={isLoading}
        queryObject={raw}
        // The server sorts by last message when the URL names no order.
        orderBy={[
          { key: "lastMessageAt", label: t("customers.list.lastMessage") },
          { key: "name", label: t("fields.name") },
        ]}
        navigateTo={(row) => row.original.id}
        renderCard={(row) => (
          <CustomerCard customer={row.original} tags={rowTags(row.original)} />
        )}
        noRecords={{
          title: t("customers.list.emptyTitle"),
          message: t("customers.list.emptyMessage"),
          action: {
            to: `/${workspaceSlug}/${ROUTES.Accounts}`,
            label: t("customers.list.connectChannel"),
          },
          icon: <IconUsers />,
        }}
      />
    </Container>
  );
};
