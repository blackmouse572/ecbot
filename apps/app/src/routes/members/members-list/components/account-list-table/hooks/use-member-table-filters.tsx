import type { Filter } from "@/components/table/data-table";
import { useWorkspaceRoles } from "@/hooks/api/workspace-roles";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ROLE_OPTIONS_PER_PAGE } from "../../../../constants";
import { useRoleLabel } from "../../../../hooks/use-role-label";

/**
 * Vai trò is the members list's one filter: the API filters by role (the
 * role page links here with it) and has no member status filter.
 */
export const useMemberTableFilters = (): Filter[] => {
  const { t } = useTranslation();
  const roleLabel = useRoleLabel();
  const { roles } = useWorkspaceRoles({ perPage: ROLE_OPTIONS_PER_PAGE });

  return useMemo(() => {
    const options = roles
      .filter((role) => role.isActive)
      .map((role) => ({ value: role.id, label: roleLabel(role).label }));

    return [
      {
        key: "role",
        type: "select",
        multiple: false,
        searchable: true,
        label: t("fields.role"),
        options,
      },
    ];
  }, [roleLabel, roles, t]);
};
