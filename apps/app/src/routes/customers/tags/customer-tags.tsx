import { _DataTable } from "@/components/table/data-table";
import { useCustomerTagList } from "@/hooks/api/customer-tags";
import { useDataTable } from "@/hooks/use-data-table";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { Button, Container, Heading } from "@medusajs/ui";
import { IconTag } from "@tabler/icons-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CustomerTagCard } from "./components/customer-tag-card";
import { CustomerTagDrawer } from "./components/customer-tag-drawer";
import { useCustomerTagColumns } from "./hooks/use-customer-tag-columns";
import type { CustomerTagDrawerTarget } from "./types";

export const CustomerTags = () => {
  const { t } = useTranslation();
  const { tags: allTags, isLoading, isError, error } = useCustomerTagList();
  const tags = useUndoableDelete().visible(allTags);
  const [editing, setEditing] = useState<CustomerTagDrawerTarget>(null);

  const columns = useCustomerTagColumns({ onEdit: (tag) => setEditing(tag) });

  // Catalog is small (seeded with 8, rarely > 50). We still use the table
  // pagination state (the DataTable shell reads it unconditionally) but pick
  // a large page size so every row renders on one page.
  const PAGE_SIZE = 100;
  const { table } = useDataTable({
    data: tags,
    columns,
    count: tags.length,
    pageSize: PAGE_SIZE,
    getRowId: (row) => row.id,
  });

  if (isError) throw error;
  return (
    <div className="flex flex-col gap-y-3">
      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <Heading>{t("settings.customerTags.title")}</Heading>
          <Button
            type="button"
            variant="primary"
            size="small"
            onClick={() => setEditing("new")}
          >
            {t("settings.customerTags.actions.create")}
          </Button>
        </div>
        <_DataTable
          table={table}
          columns={columns}
          count={tags.length}
          pageSize={PAGE_SIZE}
          isLoading={isLoading}
          renderCard={(row) => (
            <CustomerTagCard tag={row.original} onEdit={setEditing} />
          )}
          noRecords={{
            title: t("settings.customerTags.emptyTitle"),
            message: t("settings.customerTags.empty"),
            action: {
              onClick: () => setEditing("new"),
              label: t("settings.customerTags.actions.create"),
            },
            icon: <IconTag />,
          }}
        />
      </Container>

      <CustomerTagDrawer target={editing} onClose={() => setEditing(null)} />
    </div>
  );
};
