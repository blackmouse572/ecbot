import { IconTool } from "@tabler/icons-react";
import { createSelectColumn } from "@/components/table/columns";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { _DataTable } from "@/components/table/data-table";
import {
  useBatchDeleteTools,
  useListTools,
  type ToolListResponseDto,
} from "@/hooks/api/tools";
import { useBatchResultToast } from "@/hooks/use-batch-result-toast";
import { useDataTable } from "@/hooks/use-data-table";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Container, Heading, Text, usePrompt } from "@medusajs/ui";
import {
  createColumnHelper,
  type RowSelectionState,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FeatureArt } from "@/components/guide";
import { Outlet, useNavigate } from "react-router-dom";
import { TOOL_CONSTANTS } from "../../../constants";
import { ToolActions } from "./tool-actions";
import { ToolAddMenu } from "./tool-add-menu";
import { ToolCard } from "./tool-card";
import { ToolReauthButton } from "./tool-reauth-button";
import {
  useToolTableColumns,
  useToolTableFilters,
  useToolTableQuery,
} from "./hooks";

export const ToolsListTable = () => {
  const { t } = useTranslation();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();

  const { searchParams, raw } = useToolTableQuery({
    pageSize: TOOL_CONSTANTS.PAGE_SIZE,
  });
  const filters = useToolTableFilters();

  const { tools, count, isLoading, isError, error } = useListTools(
    workspaceSlug,
    searchParams,
  );

  const columns = useColumns();

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const { table } = useDataTable({
    data: tools ?? [],
    columns: columns as A,
    count,
    enablePagination: true,
    pageSize: TOOL_CONSTANTS.PAGE_SIZE,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    rowSelection: { state: rowSelection, updater: setRowSelection },
  });

  const commands = useCommands(workspaceSlug);

  if (isError) {
    throw error;
  }

  const handleMarketplace = () =>
    navigate(`/${workspaceSlug}/tools/marketplace`);

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4">
        <div>
          <Heading level="h2">{t("tools.title")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("tools.list.description")}
          </Text>
        </div>
        <ToolAddMenu />
      </div>
      <_DataTable
        table={table}
        commands={commands}
        filters={filters}
        columns={columns as A}
        count={count}
        pageSize={TOOL_CONSTANTS.PAGE_SIZE}
        search
        pagination
        isLoading={isLoading}
        queryObject={raw}
        // A phone card links itself (ToolCard), so its button isn't nested
        // in a link.
        navigateTo={isPhone ? undefined : (row) => `${row.original.id}`}
        renderCard={(row) => <ToolCard tool={row.original} />}
        orderBy={[
          { key: "name", label: t("fields.name") },
          { key: "createdAt", label: t("fields.createdAt") },
        ]}
        noRecords={{
          title: t("tools.list.noRecordsTitle"),
          message: t("tools.list.noRecordsMessage"),
          action: {
            onClick: handleMarketplace,
            label: t("tools.actions.browseMarketplace"),
          },
          illustration: <FeatureArt feature="tools" icon={<IconTool />} />,
        }}
      />
      <Outlet />
    </Container>
  );
};

// Bulk actions shown in the command bar once rows are selected.
const useCommands = (workspaceSlug: string) => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const notifyBatchResult = useBatchResultToast();
  const { batchDeleteTools } = useBatchDeleteTools(workspaceSlug);

  return useMemo(
    () => [
      {
        label: t("tools.batch.delete.label"),
        shortcut: "d",
        action: async (selection: Record<string, boolean>) => {
          const ids = Object.keys(selection);

          const confirmed = await prompt({
            title: t("tools.batch.delete.title"),
            description: t("tools.batch.delete.description", {
              count: ids.length,
            }),
            variant: "danger",
            confirmText: t("actions.delete"),
            cancelText: t("actions.cancel"),
          });

          if (!confirmed) return;

          notifyBatchResult(await batchDeleteTools(ids));
        },
      },
    ],
    [t, prompt, notifyBatchResult, batchDeleteTools],
  );
};

const columnHelper = createColumnHelper<ToolListResponseDto>();

const useColumns = () => {
  const base = useToolTableColumns();

  return useMemo(
    () => [
      createSelectColumn<ToolListResponseDto>(),
      ...base,
      columnHelper.display({
        id: "actions",
        cell: ({ row }) => (
          <div className="flex w-full items-center justify-end gap-x-1.5">
            {row.original.status === "NEEDS_REAUTH" && (
              <ToolReauthButton toolId={row.original.id} />
            )}
            <ToolActions item={row.original} />
          </div>
        ),
      }),
    ],
    [base],
  );
};
