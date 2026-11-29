import type { CustomerMergeSuggestionGetResponseDto } from "@/hooks/api/customer-merge-suggestions";
import { Button } from "@medusajs/ui";
import { IconArrowsLeftRight } from "@tabler/icons-react";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { CustomerChip } from "../components/customer-chip";
import { DetectedCell } from "../components/detected-cell";
import { MatchCell } from "../components/match-cell";

const columnHelper =
  createColumnHelper<CustomerMergeSuggestionGetResponseDto>();

export const useSuggestionColumns = ({
  onDismiss,
}: {
  onDismiss: (suggestion: CustomerMergeSuggestionGetResponseDto) => void;
}) => {
  const { t } = useTranslation();

  return useMemo(
    () => [
      columnHelper.display({
        id: "pair",
        header: () => t("customers.suggestions.table.pair"),
        cell: ({ row }) => (
          <div className="grid min-w-[440px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-4 py-2">
            <CustomerChip customer={row.original.customerA} />
            <IconArrowsLeftRight
              className="text-ui-fg-muted size-4"
              aria-hidden
            />
            <CustomerChip customer={row.original.customerB} />
          </div>
        ),
      }),
      columnHelper.display({
        id: "match",
        header: () => t("customers.suggestions.table.match"),
        cell: ({ row }) => <MatchCell {...row.original} />,
      }),
      columnHelper.accessor("createdAt", {
        header: () => t("customers.suggestions.table.createdAt"),
        cell: ({ getValue }) => <DetectedCell date={getValue()} />,
      }),
      columnHelper.display({
        id: "actions",
        cell: ({ row }) =>
          row.original.status === "PENDING" ? (
            <div className="flex items-center justify-end gap-x-2">
              <Button
                type="button"
                variant="transparent"
                size="small"
                onClick={() => onDismiss(row.original)}
              >
                {t("customers.suggestions.actions.dismiss")}
              </Button>
              <Button variant="secondary" size="small" asChild>
                <Link to={row.original.id}>
                  {t("customers.suggestions.actions.review")}
                </Link>
              </Button>
            </div>
          ) : null,
      }),
    ],
    [onDismiss, t],
  );
};
