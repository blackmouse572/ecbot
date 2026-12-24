import { IconPlus, IconUserPlus } from "@tabler/icons-react";
import { _DataTable } from "@/components/table/data-table";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { hasListQuery } from "@/components/table/data-table/has-list-query";
import { useMe, useWorkspaceMembers } from "@/hooks/api";
import { useDataTable } from "@/hooks/use-data-table";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Badge, Button, Container, Heading } from "@medusajs/ui";
import type { WorkspaceMemberListResponseDto } from "@repo/client";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import { MemberInviteDialog } from "../member-invite-dialog";
import {
  MEMBERS_PAGE_SIZE,
  useMemberColumns,
  useMemberTableFilters,
  useMemberTableQuery,
} from "./hooks";
import { MemberCard } from "./member-card";
import { MemberRowActions } from "./member-row-actions";

/** A team this small reads at a glance: no search, no filter (Doop 10b). */
const SMALL_TEAM = 10;

const column = createColumnHelper<WorkspaceMemberListResponseDto>();

/** Member columns with the row action menu pinned after them. */
const useColumnsWithActions = () => {
  const memberColumns = useMemberColumns();

  return useMemo(
    () => [
      ...memberColumns,
      column.display({
        id: "actions",
        cell: ({ row }) => <MemberRowActions member={row.original} />,
      }),
    ],
    [memberColumns],
  );
};

export const MemberListTable = () => {
  const { t } = useTranslation();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const { user } = useMe();
  const [isInviteOpen, setInviteOpen] = useState(false);
  const { raw: urlParams, searchParams } = useMemberTableQuery();
  const {
    members: rows,
    count: total,
    isLoading,
    isError,
    error,
  } = useWorkspaceMembers(searchParams);

  const memberColumns = useColumnsWithActions();
  const tableFilters = useMemberTableFilters();
  const dataTable = useDataTable({
    data: rows,
    columns: memberColumns,
    count: total,
    enablePagination: true,
    pageSize: MEMBERS_PAGE_SIZE,
    getRowId: (row) => row.id,
  });

  if (isError) throw error;

  const title = t("app.nav.members.header");
  // Keep them while a filter is on (the role page links here with ?role=),
  // or its chip could not be cleared.
  const showQuery = (total ?? 0) > SMALL_TEAM || hasListQuery(urlParams);

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4 max-sm:px-4">
        {/* Phones: the top bar already says Đội ngũ, so the card names who is in it. */}
        <Heading level="h2" className="flex items-center gap-x-2">
          {isPhone ? t("members.list.title") : title}
          {isPhone && !!total && (
            <Badge size="2xsmall" rounded="full">
              {total}
            </Badge>
          )}
        </Heading>
        <Button size="small" onClick={() => setInviteOpen(true)}>
          {isPhone && <IconPlus size={15} />}
          {isPhone
            ? t("members.inviteMember.short")
            : t("members.inviteMember.action")}
        </Button>
      </div>
      <_DataTable
        table={dataTable.table}
        columns={memberColumns}
        count={total}
        pageSize={MEMBERS_PAGE_SIZE}
        filters={showQuery ? tableFilters : undefined}
        search={showQuery}
        pagination
        isLoading={isLoading}
        queryObject={urlParams}
        navigateTo={(row) => `${row.original.id}`}
        renderCard={(row) => (
          <MemberCard
            member={row.original}
            isSelf={row.original.user.id === user?.id}
          />
        )}
        noRecords={{
          title: t("members.list.noRecordsTitle"),
          message: t("members.list.noRecordsMessage"),
          action: {
            onClick: () => setInviteOpen(true),
            label: t("members.inviteMember.action"),
          },
          icon: <IconUserPlus />,
        }}
      />
      <MemberInviteDialog open={isInviteOpen} onOpenChange={setInviteOpen} />
      <Outlet />
    </Container>
  );
};
