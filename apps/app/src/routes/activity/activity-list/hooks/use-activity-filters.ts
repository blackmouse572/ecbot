import { useMe } from "@/hooks/api";
import { useWorkspaceMembers } from "@/hooks/api/workspace-member";
import type { Filter } from "@/components/table/data-table/data-table-filter/data-table-filter";
import { useTranslation } from "react-i18next";
import { ACTIVITY_BY_BOT, ACTIVITY_SUBJECTS } from "../constants";

/** Thêm bộ lọc on the log: Người làm (the bot or a member) and Loại. */
export const useActivityFilters = (): Filter[] => {
  const { t } = useTranslation();
  const { user: me } = useMe();
  const { members } = useWorkspaceMembers({ perPage: 100 });

  return [
    {
      key: "by",
      label: t("activities.filters.by"),
      type: "select",
      options: [
        { label: t("activities.bot"), value: ACTIVITY_BY_BOT },
        ...members.map(({ user }) => ({
          label:
            user.id === me?.id ? t("activities.you") : user.name || user.email,
          value: user.id,
        })),
      ],
    },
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
