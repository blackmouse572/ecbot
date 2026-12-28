import { IconBooks } from "@tabler/icons-react";
import { createSelectColumn } from "@/components/table/columns";
import { _DataTable } from "@/components/table/data-table";
import {
  useBatchDeleteKnowledgeItems,
  useBatchProcessKnowledgeItems,
  useKnowledgeBases,
  useKnowledgeItems,
} from "@/hooks/api/knowledge-base";
import { useBatchResultToast } from "@/hooks/use-batch-result-toast";
import { useDataTable } from "@/hooks/use-data-table";
import { Container, Text, usePrompt } from "@medusajs/ui";
import {
  createColumnHelper,
  type RowSelectionState,
} from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FeatureArt } from "@/components/guide";
import { Outlet } from "react-router-dom";
import { hasListQuery } from "@/components/table/data-table/has-list-query";
import { localizeIngestError } from "@/routes/knowledge-base/utils/localize-ingest-error";
import {
  KnowledgeAttentionCard,
  KnowledgeHero,
  useKnowledgeCounts,
} from "../knowledge-overview";
import { KnowledgeItemRetryButton } from "../knowledge-overview/knowledge-item-retry-button";
import { KnowledgeItemCard } from "./knowledge-item-card";
import { KnowledgeItemTitleCell } from "./knowledge-item-title-cell";
import { LinkUpdateButton } from "@/routes/knowledge-base/components/link-update-button";
import { linkWarning } from "@/routes/knowledge-base/utils/link-warning";
import { readLinkSource } from "@/routes/knowledge-base/utils/link-source";
import { KnowledgeItemStatusCell } from "./knowledge-item-status-cell";
import { KnowledgeItemTagListCell } from "./knowledge-item-tag-list-cell";
import { KnowledgeBaseActions } from "./knowledge-base-actions";
import { KnowledgeBaseBatchTagDrawer } from "./knowledge-base-batch-tag-drawer";
import { CHATBOT_CONSTANTS } from "../../../../chatbot/constants";
import type {
  KnowledgeBaseResponseDto,
  KnowledgeItemResponseDto,
} from "@repo/client";
import {
  useKnowledgeBaseTableFilters,
  useKnowledgeBaseTableQuery,
} from "./hooks";
import { useKnowledgeTags } from "../../../../../hooks/api";
import { DateCell } from "@repo/ui/table";

export const KnowledgeBaseListTable = () => {
  const { t } = useTranslation();

  // Get first knowledge base for this workspace
  const {
    knowledgeBases,
    isLoading: kbsLoading,
    isError: kbsError,
  } = useKnowledgeBases();

  const firstKB = useMemo(() => {
    return knowledgeBases && knowledgeBases.length > 0
      ? knowledgeBases[0]
      : undefined;
  }, [knowledgeBases]);

  const { tags } = useKnowledgeTags(firstKB?.id || "");

  // Get query params from URL
  const { searchParams, raw } = useKnowledgeBaseTableQuery();

  // Get items from the first knowledge base with filters
  const {
    items,
    count,
    isLoading: itemsLoading,
    isError: itemsError,
    error,
  } = useKnowledgeItems(firstKB?.id || "", searchParams, {
    enabled: !!firstKB,
  });

  // Get filters configuration with items for tag extraction
  const filters = useKnowledgeBaseTableFilters({
    tags,
  });

  const columns = useColumns(firstKB);
  const overview = useKnowledgeCounts(firstKB?.id);

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const { table } = useDataTable({
    data: items,
    columns: columns as A,
    count,
    enablePagination: true,
    pageSize: CHATBOT_CONSTANTS.PAGE_SIZE,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    rowSelection: { state: rowSelection, updater: setRowSelection },
  });

  const [tagTargetIds, setTagTargetIds] = useState<string[] | null>(null);
  const commands = useCommands(firstKB?.id ?? "", setTagTargetIds);

  if (kbsError || itemsError) {
    throw error;
  }

  if (overview.error) {
    throw overview.error;
  }

  const isLoading = kbsLoading || itemsLoading;

  // With nothing added yet, the header's tiles are the whole page.
  const empty =
    !overview.isLoading && overview.counts.total === 0 && !hasListQuery(raw);

  return (
    <>
      {firstKB && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div
            className={overview.counts.failed > 0 ? undefined : "lg:col-span-2"}
          >
            <KnowledgeHero
              knowledgeBaseId={firstKB.id}
              counts={overview.counts}
              isLoading={overview.isLoading}
            />
          </div>
          <KnowledgeAttentionCard
            knowledgeBaseId={firstKB.id}
            items={overview.failedItems}
            count={overview.counts.failed}
          />
        </div>
      )}
      {!empty && (
        <Container className="divide-y p-0">
          <_DataTable
            table={table}
            commands={commands}
            filters={filters}
            columns={columns}
            orderBy={[
              {
                key: "createdAt",
                label: t("knowledgeBase.list.columns.created"),
              },
              {
                key: "updatedAt",
                label: t("fields.updatedAt"),
              },
              {
                key: "status",
                label: t("knowledgeBase.list.columns.status"),
              },
              {
                key: "type",
                label: t("knowledgeBase.list.columns.type"),
              },
            ]}
            count={count}
            isLoading={isLoading}
            pageSize={CHATBOT_CONSTANTS.PAGE_SIZE}
            search
            pagination
            queryObject={raw}
            navigateTo={(row) => `${firstKB?.id}/item/${row.original.id}`}
            renderCard={(row) => <KnowledgeItemCard item={row.original} />}
            noRecords={{
              title: t("knowledgeBase.list.emptyTitle"),
              message: t("knowledgeBase.list.empty"),
              illustration: (
                <FeatureArt feature="knowledge" icon={<IconBooks />} />
              ),
            }}
          />
          {firstKB && (
            <KnowledgeBaseBatchTagDrawer
              knowledgeBaseId={firstKB.id}
              itemIds={tagTargetIds}
              onClose={() => setTagTargetIds(null)}
            />
          )}
        </Container>
      )}
      <Outlet />
    </>
  );
};

// Bulk actions shown in the command bar once rows are selected.
// The backend decides which items are eligible to process and reports the rest
// as failures, so no client-side status filtering here.
const useCommands = (
  knowledgeBaseId: string,
  onAddTags: (ids: string[]) => void,
) => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const notifyBatchResult = useBatchResultToast();
  const batchDelete = useBatchDeleteKnowledgeItems(knowledgeBaseId);
  const batchProcess = useBatchProcessKnowledgeItems(knowledgeBaseId);

  return useMemo(
    () => [
      {
        label: t("knowledgeBase.batch.delete.label"),
        shortcut: "d",
        action: async (selection: Record<string, boolean>) => {
          const ids = Object.keys(selection);

          const confirmed = await prompt({
            title: t("knowledgeBase.batch.delete.title"),
            description: t("knowledgeBase.batch.delete.description", {
              count: ids.length,
            }),
            variant: "danger",
            confirmText: t("actions.delete"),
            cancelText: t("actions.cancel"),
          });

          if (!confirmed) return;

          notifyBatchResult(await batchDelete.mutateAsync(ids));
        },
      },
      {
        label: t("knowledgeBase.batch.tag.label"),
        shortcut: "t",
        action: async (selection: Record<string, boolean>) => {
          onAddTags(Object.keys(selection));
        },
      },
      {
        label: t("knowledgeBase.batch.process.label"),
        shortcut: "p",
        action: async (selection: Record<string, boolean>) => {
          notifyBatchResult(
            await batchProcess.mutateAsync(Object.keys(selection)),
          );
        },
      },
    ],
    [t, prompt, notifyBatchResult, batchDelete, batchProcess, onAddTags],
  );
};

const columnHelper = createColumnHelper<KnowledgeItemResponseDto>();
const useColumns = (kb?: KnowledgeBaseResponseDto) => {
  const { t } = useTranslation();

  return useMemo(
    () => [
      createSelectColumn<KnowledgeItemResponseDto>(),
      columnHelper.accessor("title", {
        header: t("knowledgeBase.list.columns.title"),
        cell: (info) => (
          <KnowledgeItemTitleCell
            title={info.getValue()}
            type={info.row.original.type}
            mime={info.row.original.attachment?.mime}
            provider={readLinkSource(info.row.original.metadata)?.provider}
            warning={linkWarning(info.row.original, t)}
            reason={
              info.row.original.status === "FAILED" &&
              info.row.original.errorMessage
                ? localizeIngestError(info.row.original.errorMessage, t)
                : undefined
            }
          />
        ),
      }),
      columnHelper.accessor("status", {
        header: t("knowledgeBase.list.columns.status"),
        cell: (info) => (
          <KnowledgeItemStatusCell
            errorMessage={info.row.original.errorMessage}
            processedAt={info.row.original.processedAt}
            status={info.getValue()}
          />
        ),
      }),
      columnHelper.accessor("chatbotCount", {
        header: t("knowledgeBase.list.columns.inUse"),
        cell: (info) => {
          const count = info.getValue() ?? 0;
          return count > 0 ? (
            <Text size="small" className="text-ui-fg-subtle">
              {t("knowledgeBase.list.usedBy", { count })}
            </Text>
          ) : (
            <Text size="small" className="text-ui-fg-muted">
              {t("knowledgeBase.list.notUsed")}
            </Text>
          );
        },
      }),
      columnHelper.accessor("tags", {
        header: t("knowledgeBase.list.columns.tags"),
        cell: (info) => <KnowledgeItemTagListCell tags={info.getValue()} />,
      }),
      columnHelper.accessor("updatedAt", {
        header: t("fields.updatedAt"),
        // An item never edited since it was added was last changed then.
        cell: (info) => (
          <DateCell date={info.getValue() ?? info.row.original.createdAt} />
        ),
      }),
      columnHelper.display({
        id: "actions",
        cell: (info) => (
          <div className="flex w-full items-center justify-end gap-x-1.5">
            {info.row.original.status === "FAILED" && (
              <KnowledgeItemRetryButton item={info.row.original} />
            )}
            {readLinkSource(info.row.original.metadata)?.error && (
              <LinkUpdateButton item={info.row.original} label="retry" />
            )}
            <KnowledgeBaseActions
              item={info.row.original}
              knowledgeBaseId={kb?.id}
            />
          </div>
        ),
      }),
    ],
    [t, kb?.id],
  );
};
