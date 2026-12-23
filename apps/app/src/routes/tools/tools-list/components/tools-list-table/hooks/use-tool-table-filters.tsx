import type { Filter } from "@/components/table/data-table";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

export function useToolTableFilters(): Filter[] {
  const { t } = useTranslation();

  return useMemo<Filter[]>(
    () => [
      // Where a tool comes from, in owner words: the store or set up by hand.
      {
        key: "source",
        label: t("tools.list.filters.source"),
        type: "select",
        options: [
          { label: t("tools.list.source.ready"), value: "READY" },
          { label: t("tools.list.source.custom"), value: "CUSTOM" },
        ],
        multiple: false,
        searchable: false,
      },
      {
        key: "status",
        label: t("tools.list.filters.status"),
        type: "select",
        options: [
          {
            label: t("tools.list.filters.statusOptions.active"),
            value: "ACTIVE",
          },
          {
            label: t("tools.list.filters.statusOptions.needsreauth"),
            value: "NEEDS_REAUTH",
          },
          {
            label: t("tools.list.filters.statusOptions.expired"),
            value: "EXPIRED",
          },
          {
            label: t("tools.list.filters.statusOptions.revoked"),
            value: "REVOKED",
          },
        ],
        multiple: false,
        searchable: false,
      },
    ],
    [t],
  );
}
