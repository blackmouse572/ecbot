import { Table } from "@medusajs/ui";
import type { ComponentPropsWithoutRef } from "react";
import { useTranslation } from "react-i18next";

type PaginationProps = Omit<
  ComponentPropsWithoutRef<typeof Table.Pagination>,
  "translations"
>;

/** Medusa's table pagination with the app's words. */
export const DataTablePagination = (props: PaginationProps) => {
  const { t } = useTranslation();

  const translations = {
    of: t("general.of"),
    results: t("general.results"),
    pages: t("general.pages"),
    prev: t("general.prev"),
    next: t("general.next"),
  };

  return (
    <Table.Pagination
      className="flex-shrink-0 [&_p]:whitespace-nowrap max-sm:flex-col max-sm:items-start max-sm:gap-y-1"
      {...props}
      translations={translations}
    />
  );
};
