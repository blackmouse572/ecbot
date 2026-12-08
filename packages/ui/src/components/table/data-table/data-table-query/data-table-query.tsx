import type { ReactNode } from "react";
import type { Filter } from "..";
import { DataTableFilter } from "../data-table-filter";
import {
  DataTableOrderBy,
  type DataTableOrderByKey,
} from "../data-table-order-by";
import { DataTableSearch } from "../data-table-search";

export interface DataTableQueryProps<TData> {
  search?: boolean | "autofocus";
  orderBy?: DataTableOrderByKey<TData>[];
  filters?: Filter[];
  prefix?: string;
  // Buttons for the whole table (e.g. a bulk action), shown before search/sort.
  actions?: ReactNode;
}

export const DataTableQuery = <TData,>({
  search,
  orderBy,
  filters,
  prefix,
  actions,
}: DataTableQueryProps<TData>) => {
  return (
    (search || orderBy || filters || prefix || actions) && (
      <div className="flex flex-wrap items-start justify-between gap-4 px-6 py-4">
        <div className="min-w-0 sm:w-full sm:max-w-[60%]">
          {filters && filters.length > 0 && (
            <DataTableFilter filters={filters} prefix={prefix} />
          )}
        </div>
        <div className="flex shrink-0 items-center gap-x-2">
          {actions}
          {search && (
            <DataTableSearch
              prefix={prefix}
              autofocus={search === "autofocus"}
            />
          )}
          {orderBy && <DataTableOrderBy keys={orderBy} prefix={prefix} />}
        </div>
      </div>
    )
  );
};
