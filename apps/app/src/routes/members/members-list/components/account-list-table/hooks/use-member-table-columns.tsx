import { headerLabel } from "@/components/table/columns";
import { useMe } from "@/hooks/api";
import { useDate } from "@/hooks/use-date";
import type { WorkspaceMemberListResponseDto } from "@repo/client";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { MembersNameCell } from "../member-name-cell";
import { MembersRoleCell } from "../member-role-cell";

const column = createColumnHelper<WorkspaceMemberListResponseDto>();

export const useMemberColumns = () => {
  const { t } = useTranslation();
  const date = useDate();
  const { user } = useMe();
  const selfId = user?.id;

  const columns = useMemo(
    () => [
      column.display({
        id: "name",
        header: () => headerLabel(t("fields.name")),
        cell: ({ row }) => (
          <MembersNameCell
            member={row.original}
            isSelf={row.original.user.id === selfId}
          />
        ),
      }),
      column.display({
        id: "role",
        header: () => headerLabel(t("fields.role")),
        cell: ({ row }) => (
          <MembersRoleCell size="small" memberRole={row.original.role} />
        ),
      }),
      column.display({
        id: "lastActiveAt",
        header: () => headerLabel(t("members.list.lastActiveAt")),
        cell: ({ row }) => (
          <span className="txt-compact-small tabular-nums">
            {date.getShortDate(row.original.lastActiveAt)}
          </span>
        ),
      }),
    ],
    [date, selfId, t],
  );

  return columns;
};
