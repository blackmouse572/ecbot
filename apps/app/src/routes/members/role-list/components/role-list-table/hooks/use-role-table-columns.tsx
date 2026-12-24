import { headerLabel } from "@/components/table/columns";
import type { RoleListResponseDto } from "@repo/client";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { RoleHolders } from "@/routes/members/components/role-holders";
import { RoleKindBadge } from "@/routes/members/components/role-kind-badge";
import { useRoleLabel } from "@/routes/members/hooks/use-role-label";

const columnHelper = createColumnHelper<RoleListResponseDto>();

/** Vai trò, Loại and Người giữ (Doop 10c). */
export const useRoleTableColumns = () => {
  const { t } = useTranslation();
  const roleLabel = useRoleLabel();

  return useMemo(
    () => [
      columnHelper.display({
        id: "name",
        header: () => headerLabel(t("fields.role")),
        cell: ({ row }) => {
          const { label, description } = roleLabel(row.original);

          return (
            <span className="flex min-w-[30rem] max-w-2xl flex-col py-2">
              <span className="txt-compact-small-plus">{label}</span>
              {description && (
                <span className="txt-compact-small text-ui-fg-subtle whitespace-normal">
                  {description}
                </span>
              )}
            </span>
          );
        },
      }),
      columnHelper.display({
        id: "kind",
        header: () => headerLabel(t("fields.type")),
        cell: ({ row }) => <RoleKindBadge type={row.original.type} />,
      }),
      columnHelper.display({
        id: "holders",
        header: () => headerLabel(t("roles.holders.title")),
        cell: ({ row }) => (
          <RoleHolders
            roleId={row.original.id}
            count={row.original.memberCount}
            inRow
          />
        ),
      }),
    ],
    [t, roleLabel],
  );
};
