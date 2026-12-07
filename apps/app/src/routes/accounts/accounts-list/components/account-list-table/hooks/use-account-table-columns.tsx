import { headerLabel } from "@/components/table/columns";
import type { AccountListResponseDto } from "@repo/client";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AccountChatbotCell } from "../account-chatbot-cell";
import { AccountImportCell } from "../account-import-cell";
import { AccountNameCell } from "../account-name-cell";
import { AccountStatusCell } from "../account-status-cell";
import { channelOf } from "@/components/platform-icon/channel-catalog";

const columnHelper = createColumnHelper<AccountListResponseDto>();

export const useAccountTableColumns = () => {
  const { t } = useTranslation();

  return useMemo(() => {
    return [
      columnHelper.display({
        id: "name",
        header: () => headerLabel(t("accounts.columns.channel")),
        cell: ({ row }) => (
          <AccountNameCell
            type={row.original.type}
            name={row.original.name}
            subtitle={channelOf(row.original.type).label}
          />
        ),
      }),
      columnHelper.display({
        id: "status",
        header: () => headerLabel(t("fields.status")),
        cell: ({ row }) => (
          <AccountStatusCell
            status={row.original.status}
            failing={!!row.original.sendFailingSince}
            repliesPaused={row.original.repliesPaused}
          />
        ),
      }),
      columnHelper.display({
        id: "chatbot",
        header: () => headerLabel(t("chatbot.title")),
        cell: ({ row }) => (
          <AccountChatbotCell chatbot={row.original.chatbot} />
        ),
      }),
      columnHelper.display({
        id: "historyImport",
        header: () => headerLabel(t("accounts.historyImport.column")),
        cell: ({ row }) => (
          <AccountImportCell
            type={row.original.type}
            historyImport={row.original.historyImport}
          />
        ),
      }),
    ];
  }, [t]);
};
