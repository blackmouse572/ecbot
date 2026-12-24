import { DateCell } from "@repo/ui/table";
import { Text } from "@medusajs/ui";
import type { SkillListResponseDto } from "@repo/client";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

const columnHelper = createColumnHelper<SkillListResponseDto>();

export const useSkillTableColumns = () => {
  const { t } = useTranslation();

  return useMemo(
    () => [
      columnHelper.display({
        id: "name",
        header: () => t("fields.name"),
        cell: ({ row }) => (
          <span className="txt-compact-small font-medium">
            {row.original.name}
          </span>
        ),
      }),
      columnHelper.display({
        id: "description",
        header: () => t("skills.list.whenToUse"),
        cell: ({ row }) => (
          <span className="txt-compact-small line-clamp-1 text-ui-fg-subtle">
            {row.original.description ?? ""}
          </span>
        ),
      }),
      columnHelper.display({
        id: "inUse",
        header: () => t("skills.list.inUse"),
        cell: ({ row }) => {
          const count = row.original.chatbotCount ?? 0;

          return count > 0 ? (
            <Text size="small" className="text-ui-fg-subtle">
              {t("skills.list.usedBy", { count })}
            </Text>
          ) : (
            <Text size="small" className="text-ui-fg-muted">
              {t("skills.list.notUsed")}
            </Text>
          );
        },
      }),
      columnHelper.display({
        id: "updatedAt",
        header: () => t("fields.updatedAt"),
        // A skill never edited since it was made was last changed then.
        cell: ({ row }) => (
          <DateCell date={row.original.updatedAt ?? row.original.createdAt} />
        ),
      }),
    ],
    [t],
  );
};
