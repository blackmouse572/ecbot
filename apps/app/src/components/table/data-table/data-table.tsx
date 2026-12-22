import { clx } from "@medusajs/ui";
import {
  NoRecords,
  TableSkeleton,
  type NoRecordsProps,
} from "@repo/ui/common-components";
import { memo } from "react";
import { DataTableQuery, type DataTableQueryProps } from "./data-table-query";
import { DataTableRoot, type DataTableRootProps } from "./data-table-root";

interface DataTableProps<TData>
  extends
    Omit<DataTableRootProps<TData>, "noResults">,
    DataTableQueryProps<TData> {
  isLoading?: boolean;
  pageSize: number;
  queryObject?: Record<string, A>;
  noRecords?: Pick<
    NoRecordsProps,
    "title" | "message" | "action" | "icon" | "illustration"
  >;
}

// Maybe we should use the memoized version of DataTableRoot
// const MemoizedDataTableRoot = memo(DataTableRoot) as typeof DataTableRoot
const MemoizedDataTableQuery = memo(DataTableQuery) as typeof DataTableQuery;

/**
 * @deprecated Use the DataTable component from "/components/data-table" instead
 */
export const _DataTable = <TData,>({
  table,
  columns,
  pagination,
  navigateTo,
  commands,
  count = 0,
  search = false,
  orderBy,
  filters,
  prefix,
  queryObject = {},
  pageSize,
  isLoading = false,
  noHeader = false,
  layout = "fit",
  renderCard,
  renderGroupHeader,
  noRecords: noRecordsProps = {},
}: DataTableProps<TData>) => {
  if (isLoading) {
    return (
      <TableSkeleton
        layout={layout}
        rowCount={pageSize}
        search={!!search}
        filters={!!filters?.length}
        orderBy={!!orderBy?.length}
        pagination={!!pagination}
      />
    );
  }

  // Pagination and sorting are not filters: a leftover `?page=2` on an empty
  // list must still show the "create your first" state, not "no results".
  const noQuery = Object.entries(queryObject).every(
    ([key, value]) =>
      key === "page" ||
      key === "perPage" ||
      key === "order" ||
      key === "orderBy" ||
      key === "orderDirection" ||
      !value,
  );
  const noResults = !isLoading && count === 0 && !noQuery;
  const noRecords = !isLoading && count === 0 && noQuery;

  if (noRecords) {
    return (
      <NoRecords
        className={clx({
          "flex h-full flex-col overflow-hidden": layout === "fill",
        })}
        {...noRecordsProps}
      />
    );
  }

  return (
    <div
      className={clx("divide-y", "[&_[data-slot='no-result']]:min-h-[400px]", {
        "flex h-full flex-col overflow-hidden": layout === "fill",
      })}
    >
      <MemoizedDataTableQuery
        search={search}
        orderBy={orderBy}
        filters={filters}
        prefix={prefix}
      />
      <DataTableRoot
        table={table}
        count={count}
        columns={columns}
        pagination
        navigateTo={navigateTo}
        commands={commands}
        noResults={noResults}
        noHeader={noHeader}
        layout={layout}
        renderCard={renderCard}
        renderGroupHeader={renderGroupHeader}
      />
    </div>
  );
};
