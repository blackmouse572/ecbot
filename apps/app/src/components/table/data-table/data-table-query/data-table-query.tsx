import type { Filter } from "..";
import type { ReactNode } from "react";
import { useMediaQuery } from "@/hooks/use-media-query";
import { PHONE_QUERY } from "../constants";
import { DataTableFilter } from "../data-table-filter";
import {
  DataTableOrderBy,
  type DataTableOrderByKey,
} from "../data-table-order-by";
import { DataTableSearch } from "../data-table-search";

/** `true` shows the search box; `"autofocus"` also focuses it on mount. */
type SearchMode = boolean | "autofocus";

export interface DataTableQueryProps<TData> {
  search?: SearchMode;
  orderBy?: DataTableOrderByKey<TData>[];
  filters?: Filter[];
  prefix?: string;
  /** Buttons that act on the list itself ("Chọn nhiều"), before the search. */
  actions?: ReactNode;
}

export const DataTableQuery = <TData,>({
  search,
  orderBy,
  filters,
  prefix,
  actions,
}: DataTableQueryProps<TData>) => {
  // On a phone the filter is an icon next to the search box.
  const isPhone = useMediaQuery(PHONE_QUERY);
  // A prefix alone (a second list on the page) draws no empty bar.
  const hasBar = !!(search || orderBy || filters?.length || actions);

  if (isPhone) {
    return (
      hasBar && (
        <div className="flex items-center gap-x-2 px-4 py-3">
          {search && (
            <div className="min-w-0 flex-1 [&_input]:w-full">
              <DataTableSearch
                prefix={prefix}
                autofocus={search === "autofocus"}
              />
            </div>
          )}
          {filters && filters.length > 0 && (
            <DataTableFilter filters={filters} prefix={prefix} iconTrigger />
          )}
          {orderBy && <DataTableOrderBy keys={orderBy} prefix={prefix} />}
          {actions}
        </div>
      )
    );
  }

  return (
    hasBar && (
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
