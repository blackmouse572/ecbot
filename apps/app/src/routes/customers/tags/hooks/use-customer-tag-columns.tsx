import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { CustomerTagRowActions } from "../components/customer-tag-row-actions";
import { TagAgentActionCell } from "../components/tag-agent-action-cell";
import { TagCustomersCell } from "../components/tag-customers-cell";

const columnHelper = createColumnHelper<CustomerTagGetResponseDto>();

export const useCustomerTagColumns = ({
  onEdit,
}: {
  onEdit: (tag: CustomerTagGetResponseDto) => void;
}) => {
  const { t } = useTranslation();

  return useMemo(
    () => [
      columnHelper.display({
        id: "name",
        header: () => t("settings.customerTags.fields.name"),
        cell: ({ row }) => (
          <span className="txt-compact-small-plus text-ui-fg-base">
            {row.original.emoji && <span>{row.original.emoji} </span>}
            {row.original.name}
          </span>
        ),
      }),
      columnHelper.display({
        id: "description",
        header: () => t("settings.customerTags.fields.description"),
        cell: ({ row }) => (
          <span className="text-ui-fg-subtle line-clamp-1">
            {row.original.description ?? ""}
          </span>
        ),
      }),
      columnHelper.display({
        id: "agentAction",
        header: () => t("settings.customerTags.agentAction.column"),
        cell: ({ row }) => <TagAgentActionCell tag={row.original} />,
      }),
      columnHelper.display({
        id: "customers",
        header: () => t("settings.customerTags.customers.column"),
        cell: ({ row }) => (
          <TagCustomersCell
            tagId={row.original.id}
            count={row.original.customerCount}
          />
        ),
      }),
      columnHelper.display({
        id: "actions",
        cell: ({ row }) => (
          <CustomerTagRowActions tag={row.original} onEdit={onEdit} />
        ),
      }),
    ],
    [onEdit, t],
  );
};
