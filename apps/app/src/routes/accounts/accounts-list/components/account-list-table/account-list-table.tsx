import { historyImportPollMs } from "@/components/account-history-import";
import { IconPlugConnected } from "@tabler/icons-react";
import { Container, Heading, Skeleton, Text, usePrompt } from "@medusajs/ui";
import { NoRecords } from "@repo/ui/common-components";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FeatureArt } from "@/components/guide";
import { Outlet, useLoaderData } from "react-router-dom";

import { DataTableGrid } from "@/components/table/data-table/data-table-grid";
import { DataTableQuery } from "@/components/table/data-table/data-table-query";
import { DataTableSelectToggle } from "@/components/table/data-table/data-table-select-toggle";
import { hasListQuery } from "@/components/table/data-table/has-list-query";
import { ConnectChannelButton } from "@/components/channel-connect/connect-channel-button";
import { useAccounts, useBatchUnlinkAccounts } from "@/hooks/api";
import { useBatchResultToast } from "@/hooks/use-batch-result-toast";
import { useDataTable } from "@/hooks/use-data-table";
import type { AccountListResponseDto } from "@repo/client";
import type { RowSelectionState } from "@tanstack/react-table";
import { isPersonalAccountType } from "@/routes/chatbot/chatbot-create/agent-builder/channel-accounts";
import { accountsLoader } from "../../loader";
import { AccountCard } from "../account-card";
import { useAccountTableQuery } from "./hooks";
import { useAccountTableFilters } from "./hooks/use-account-table-filters";
import { ACCOUNTS_PAGE_SIZE } from "./hooks/use-account-table-query";

/** The grid needs rows, not cells: every card draws its own channel. */
const NO_COLUMNS: never[] = [];

/**
 * The Kênh list: a header card with the search and filters, then one card per
 * channel on the page ground (Doop 05a). Picking several for the bulk bar
 * starts from "Chọn nhiều", so the cards don't carry checkboxes by default.
 */
export const AccountListTable = () => {
  const { t } = useTranslation();

  const initialData = useLoaderData() as Awaited<
    ReturnType<typeof accountsLoader>
  >;

  const { searchParams, raw } = useAccountTableQuery({
    pageSize: ACCOUNTS_PAGE_SIZE,
  });
  const {
    accounts: fetched,
    count,
    isLoading,
    isError,
    error,
  } = useAccounts(
    {
      ...(searchParams as A),
    },
    {
      initialData,
      // Keep the cards' import line current while any import is moving.
      refetchInterval: (query) =>
        historyImportPollMs(
          // The list response types its rows loosely; they are list DTOs.
          ((query.state.data?.data ?? []) as AccountListResponseDto[]).map(
            (account) => account.historyImport,
          ),
        ),
    },
  );
  // Personal profiles are hidden, not deleted. The server total stays as is,
  // since it drives pagination; it is an upper bound while any are hidden.
  const accounts = fetched?.filter((a) => !isPersonalAccountType(a.type));
  // The header counts what the cards show: exact on one page, close past it.
  const shown = count - ((fetched?.length ?? 0) - (accounts?.length ?? 0));
  const facets = useAccountTableFilters();

  const [selecting, setSelecting] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const { table } = useDataTable({
    data: accounts ?? [],
    columns: NO_COLUMNS,
    count,
    enablePagination: true,
    pageSize: ACCOUNTS_PAGE_SIZE,
    getRowId: (row) => row.id,
    enableRowSelection: true,
    rowSelection: { state: rowSelection, updater: setRowSelection },
  });

  const commands = useCommands();

  if (isError) {
    throw error;
  }

  const noRecords = !isLoading && count === 0 && !hasListQuery(raw);

  const toggleSelecting = (on: boolean) => {
    setSelecting(on);
    if (!on) setRowSelection({});
  };

  return (
    <>
      <Container className="divide-y p-0">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex min-w-0 items-baseline gap-x-2">
            <Heading level="h2">{t("channels.title")}</Heading>
            {shown > 0 && (
              <Text size="small" className="text-ui-fg-muted">
                {t("channels.count", { count: shown })}
              </Text>
            )}
          </div>
          <ConnectChannelButton variant="primary" to="create">
            {t("actions.connectChannel")}
          </ConnectChannelButton>
        </div>
        {noRecords ? (
          <NoRecords
            title={t("accounts.list.noRecordsTitle")}
            message={t("accounts.list.noRecordsMessage")}
            action={{ to: "create", label: t("actions.connectChannel") }}
            illustration={
              <FeatureArt feature="accounts" icon={<IconPlugConnected />} />
            }
          />
        ) : (
          <DataTableQuery
            search
            filters={facets}
            orderBy={[
              { key: "name", label: t("fields.name") },
              { key: "createdAt", label: t("fields.createdAt") },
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
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-44 rounded-lg" />
          ))}
        </div>
      ) : (
        !noRecords && (
          <DataTableGrid
            table={table}
            count={count}
            pageSize={ACCOUNTS_PAGE_SIZE}
            noResults={count === 0}
            commands={commands}
            renderCard={(row) => (
              <AccountCard
                item={row.original}
                selecting={selecting}
                selected={row.getIsSelected()}
                onSelectedChange={row.toggleSelected}
              />
            )}
          />
        )
      )}
      <Outlet />
    </>
  );
};

// Bulk actions shown in the command bar once cards are picked.
const useCommands = () => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const notifyBatchResult = useBatchResultToast();
  const batchUnlink = useBatchUnlinkAccounts();

  return useMemo(
    () => [
      {
        label: t("accounts.delete.label"),
        shortcut: "d",
        action: async (selection: Record<string, boolean>) => {
          const ids = Object.keys(selection);

          const confirmed = await prompt({
            title: t("accounts.delete.batchTitle", { count: ids.length }),
            description: t("accounts.delete.batchDescription", {
              count: ids.length,
            }),
            variant: "danger",
            confirmText: t("accounts.delete.label"),
            cancelText: t("actions.cancel"),
          });

          if (!confirmed) return;

          notifyBatchResult(await batchUnlink.mutateAsync(ids));
        },
      },
    ],
    [t, prompt, notifyBatchResult, batchUnlink],
  );
};
