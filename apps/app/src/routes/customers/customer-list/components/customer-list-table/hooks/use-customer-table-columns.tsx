import { MarketingStageBadge } from "@/components/customer-marketing";
import { SortableHeader } from "@/components/table/columns/sortable-header";
import type { CustomerGetResponseDto } from "@/hooks/api";
import {
  useCustomerTagList,
  type CustomerTagGetResponseDto,
} from "@/hooks/api/customer-tags";
import { useDate } from "@/hooks/use-date";
import { Text } from "@medusajs/ui";
import { createColumnHelper } from "@tanstack/react-table";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CustomerNameCell } from "../components/customer-name-cell";
import { TagsCell } from "../components/tags-cell";

const columnHelper = createColumnHelper<CustomerGetResponseDto>();

/** The workspace tags of a customer row; a deleted tag is skipped. */
export const useCustomerRowTags = () => {
  const { tags } = useCustomerTagList();
  const tagsById = useMemo(
    () => new Map(tags.map((tag) => [tag.id, tag])),
    [tags],
  );

  return useCallback(
    (customer: CustomerGetResponseDto) =>
      (customer.tagIds ?? [])
        .map((id) => tagsById.get(id))
        .filter((tag): tag is CustomerTagGetResponseDto => !!tag),
    [tagsById],
  );
};

/** Frame 03a: Tên, Nhãn, Giai đoạn, Lần nhắn cuối. */
export const useCustomerTableColumns = () => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const rowTags = useCustomerRowTags();

  return useMemo(
    () => [
      columnHelper.display({
        id: "name",
        header: () => <SortableHeader field="name" label={t("fields.name")} />,
        cell: ({ row }) => <CustomerNameCell customer={row.original} />,
      }),
      columnHelper.display({
        id: "tags",
        header: () => t("customers.list.tags"),
        cell: ({ row }) => <TagsCell tags={rowTags(row.original)} />,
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
        id: "lastMessageAt",
        header: () => (
          <SortableHeader
            field="lastMessageAt"
            label={t("customers.list.lastMessage")}
            isDefault
          />
        ),
        cell: ({ row }) => (
          <Text size="small" className="whitespace-nowrap">
            {getShortDate(row.original.lastMessageAt)}
          </Text>
        ),
      }),
    ],
    [t, getShortDate, rowTags],
  );
};
