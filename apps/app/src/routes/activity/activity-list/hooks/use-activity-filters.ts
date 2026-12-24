import { useMe } from "@/hooks/api";
import { useWorkspaceMembers } from "@/hooks/api/workspace-member";
import { useIsWorkspaceOwner } from "@/hooks/use-is-workspace-owner";
import type { Filter } from "@/components/table/data-table/data-table-filter/data-table-filter";
import { useTranslation } from "react-i18next";
import { ACTIVITY_BY_BOT, ACTIVITY_SUBJECTS } from "../constants";

/**
 * Thêm bộ lọc on the log: Người làm (the bot or a member) and Loại. A member
 * sees only their own rows (the API keeps it so), so only the owner gets
 * Người làm.
 */
export const useActivityFilters = (): Filter[] => {
  const { t } = useTranslation();
  const { user: me } = useMe();
  const { isOwner } = useIsWorkspaceOwner();
  const { members } = useWorkspaceMembers({ perPage: 100 });

  const by: Filter[] = isOwner
    ? [
        {
          key: "by",
          label: t("activities.filters.by"),
          type: "select",
          options: [
            { label: t("activities.bot"), value: ACTIVITY_BY_BOT },
            ...members.map(({ user }) => ({
              label:
                user.id === me?.id
                  ? t("activities.you")
                  : user.name || user.email,
              value: user.id,
            })),
          ],
        },
      ]
    : [];

  return [
    ...by,
    {
      key: "subject",
      label: t("activities.filters.subject"),
      type: "select",
      multiple: true,
      options: Object.keys(ACTIVITY_SUBJECTS).map((key) => ({
        label: t(`activities.filters.subjects.${key}` as never),
        value: key,
      })),
    },
  ];
};
