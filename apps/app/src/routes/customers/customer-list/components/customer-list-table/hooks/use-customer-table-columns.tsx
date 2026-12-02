import {
  MarketingPermissionLabel,
  MarketingStageBadge,
} from "@/components/customer-marketing";
import type { CustomerGetResponseDto } from "@/hooks/api";
import {
  useCustomerTagList,
  type CustomerTagGetResponseDto,
} from "@/hooks/api/customer-tags";
import { useFeatureFlags } from "@/hooks/api/feature-flags";
import { CreatedAtCell } from "@/components/table/table-cells/common/created-at-cell";
import { TextCell } from "@/components/table/table-cells/common/text-cell";
import { Text } from "@medusajs/ui";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ConversationsCell } from "../components/conversations-cell";
import { FirstSourceCell } from "../components/first-source-cell";
import { TagsCell } from "../components/tags-cell";

const columnHelper = createColumnHelper<CustomerGetResponseDto>();

export const useCustomerTableColumns = () => {
  const { t } = useTranslation();
  const { flags } = useFeatureFlags();
  const { tags } = useCustomerTagList();

  const tagsById = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags],
  );

  return useMemo(
    () => [
      columnHelper.accessor("name", {
        header: () => t("fields.name"),
        cell: ({ getValue }) =>
          getValue() ? (
            <TextCell text={getValue() ?? undefined} />
          ) : (
            <Text size="small" className="text-ui-fg-muted">
              {t("customers.list.unnamed")}
            </Text>
          ),
      }),
      columnHelper.accessor("phone", {
        header: () => t("customers.list.phone"),
        cell: ({ getValue }) => <TextCell text={getValue() ?? undefined} />,
      }),
      columnHelper.accessor("email", {
        header: () => t("fields.email"),
        cell: ({ getValue }) => <TextCell text={getValue() ?? undefined} />,
      }),
      columnHelper.display({
        id: "tags",
        header: () => t("customers.list.tags"),
        // A deleted tag is missing from the workspace list: skip it.
        cell: ({ row }) => (
          <TagsCell
            tags={(row.original.tagIds ?? [])
              .map((id) => tagsById.get(id))
              .filter((tag): tag is CustomerTagGetResponseDto => !!tag)}
          />
        ),
      }),
      columnHelper.display({
        id: "stage",
        header: () => t("customers.list.stage"),
        cell: ({ row }) => {
          const marketing = row.original.marketing;

          return marketing ? (
            <MarketingStageBadge
              stage={marketing.stage}
              dormant={marketing.dormant}
              className="self-center"
            />
          ) : null;
        },
      }),
      columnHelper.display({
        id: "permission",
        header: () => t("customers.list.permission"),
        cell: ({ row }) => {
          const marketing = row.original.marketing;

          return marketing ? (
            <MarketingPermissionLabel
              permission={marketing.permission}
              permissionUntil={marketing.permissionUntil}
              hostile={marketing.hostile}
            />
          ) : null;
        },
      }),
      ...(flags.customerSources
        ? [
            columnHelper.display({
              id: "firstSource",
              header: () => t("customers.list.firstSource"),
              cell: ({ row }) =>
                row.original.marketing ? (
                  <FirstSourceCell
                    source={row.original.marketing.firstSource}
                  />
                ) : null,
            }),
          ]
        : []),
      columnHelper.display({
        id: "conversations",
        header: () => t("customers.list.conversations"),
        cell: ({ row }) => (
          <ConversationsCell
            conversationCount={row.original.conversationCount ?? 0}
            channels={row.original.channels ?? []}
          />
        ),
      }),
      columnHelper.accessor("createdAt", {
        header: () => t("customers.list.firstSeen"),
        cell: ({ getValue }) => <CreatedAtCell date={getValue()} />,
      }),
    ],
    [t, flags.customerSources, tagsById],
  );
};
