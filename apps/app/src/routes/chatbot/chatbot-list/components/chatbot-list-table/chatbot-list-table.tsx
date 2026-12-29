import { IconRobot } from "@tabler/icons-react";
import { DataTableQuery } from "@/components/table/data-table/data-table-query";
import { DataTableGrid } from "@/components/table/data-table/data-table-grid";
import { DataTableSelectToggle } from "@/components/table/data-table/data-table-select-toggle";
import { hasListQuery } from "@/components/table/data-table/has-list-query";
import {
  useBatchDeleteChatbots,
  useBatchToggleChatbotActive,
  useChatbots,
} from "@/hooks/api";
import { useBatchResultToast } from "@/hooks/use-batch-result-toast";
import { useDataTable } from "@/hooks/use-data-table";
import { PlusMini } from "@medusajs/icons";
import {
  Button,
  Container,
  Heading,
  Skeleton,
  Text,
  usePrompt,
} from "@medusajs/ui";
import { NoRecords } from "@repo/ui/common-components";
import type { RowSelectionState } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FeatureArt } from "@/components/guide";
import { Link, useLoaderData } from "react-router-dom";
import { CHATBOT_CONSTANTS } from "../../../constants";
import { chatbotLoader } from "../../loader";
import { ChatbotCard } from "../chatbot-card";
import { LearnRunCards, useShownLearnRuns } from "../learn-run-cards";
import {
  useChatbotConversationCounts,
  useChatbotTableFilters,
  useChatbotTableQuery,
} from "./hooks";

/** The grid needs rows, not cells: every card draws its own agent. */
const NO_COLUMNS: never[] = [];

/**
 * The agent list: a header card with the search and filters, then one card
 * per agent on the page ground (Doop 02a). Picking several for the bulk bar
 * starts from "Chọn nhiều", so the cards don't carry checkboxes by default.
 */
export const ChatbotListTable = () => {
  const { t } = useTranslation();

  const initialData = useLoaderData() as Awaited<
    ReturnType<typeof chatbotLoader>
  >;

  const { searchParams, raw } = useChatbotTableQuery();
  const facets = useChatbotTableFilters();
  const { chatbots, count, isLoading, isError, error } = useChatbots(
    { ...searchParams },
    { initialData },
  );
  const conversations = useChatbotConversationCounts();

  const [selecting, setSelecting] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const { table } = useDataTable({
    data: chatbots ?? [],
    columns: NO_COLUMNS,
    count,
    enablePagination: true,
    pageSize: CHATBOT_CONSTANTS.PAGE_SIZE,
    getRowId: (row) => row.id as string,
    enableRowSelection: true,
    rowSelection: { state: rowSelection, updater: setRowSelection },
  });

  const commands = useCommands();

  if (isError) {
    throw error;
  }

  const filtered = hasListQuery(raw);
  const learnRuns = useShownLearnRuns();
  // A learning card says what's coming, so the empty state steps aside.
  const noRecords = !isLoading && count === 0 && !filtered;
  const showEmpty = noRecords && !learnRuns.length;

  const toggleSelecting = (on: boolean) => {
    setSelecting(on);
    if (!on) setRowSelection({});
  };

  return (
    <>
      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex min-w-0 items-baseline gap-x-2">
            <Heading level="h2">{t("chatbot.title")}</Heading>
            {count > 0 && (
              <Text size="small" className="text-ui-fg-muted">
                {t("chatbot.list.count", { count })}
              </Text>
            )}
          </div>
          <Button size="small" asChild>
            <Link to="create">
              <PlusMini />
              {t("actions.create")}
            </Link>
          </Button>
        </div>
        {showEmpty ? (
          <NoRecords
            title={t("chatbot.list.noRecordsTitle")}
            message={t("chatbot.list.noRecordsMessage")}
            action={{ to: "create", label: t("chatbot.list.createFirst") }}
            illustration={<FeatureArt feature="chatbot" icon={<IconRobot />} />}
          />
        ) : (
          <DataTableQuery
            search
            filters={facets}
            orderBy={[
              { key: "name", label: t("fields.name") },
              { key: "type", label: t("fields.type") },
              { key: "status", label: t("fields.status") },
              { key: "updatedAt", label: t("fields.updatedAt") },
            ]}
            actions={
              count > 0 && (
                <DataTableSelectToggle
                  pressed={selecting}
                  onPressedChange={toggleSelecting}
                />
              )
            }
          />
        )}
      </Container>
      <LearnRunCards shown={learnRuns} />
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-56 rounded-lg" />
          ))}
        </div>
      ) : (
        !noRecords && (
          <DataTableGrid
            table={table}
            count={count}
            noResults={count === 0}
            commands={commands}
            renderCard={(row) => (
              <ChatbotCard
                item={row.original}
                // Undefined until the analytics load; an agent missing from
                // them had no conversations this week.
                conversations={
                  conversations && (conversations.get(row.original.id) ?? 0)
                }
                selecting={selecting}
                selected={row.getIsSelected()}
                onSelectedChange={row.toggleSelected}
              />
            )}
          />
        )
      )}
    </>
  );
};

// Bulk actions shown in the command bar once rows are selected.
const useCommands = () => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const notifyBatchResult = useBatchResultToast();
  const batchDelete = useBatchDeleteChatbots();
  const batchToggleActive = useBatchToggleChatbotActive();

  return useMemo(
    () => [
      {
        label: t("chatbot.batch.delete.label"),
        shortcut: "d",
        action: async (selection: Record<string, boolean>) => {
          const ids = Object.keys(selection);

          const confirmed = await prompt({
            title: t("chatbot.batch.delete.title"),
            description: t("chatbot.batch.delete.description", {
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
        label: t("chatbot.batch.activate.label"),
        shortcut: "a",
        action: async (selection: Record<string, boolean>) => {
          notifyBatchResult(
            await batchToggleActive.mutateAsync({
              ids: Object.keys(selection),
              active: true,
            }),
          );
        },
      },
      {
        label: t("chatbot.batch.deactivate.label"),
        shortcut: "s",
        action: async (selection: Record<string, boolean>) => {
          notifyBatchResult(
            await batchToggleActive.mutateAsync({
              ids: Object.keys(selection),
              active: false,
            }),
          );
        },
      },
    ],
    [t, prompt, notifyBatchResult, batchDelete, batchToggleActive],
  );
};
