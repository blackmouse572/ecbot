import { NoResults } from "@repo/ui/common-components";
import type { Row, Table as ReactTable } from "@tanstack/react-table";
import type { ReactNode } from "react";
import {
  type BulkCommand,
  DataTableCommandBar,
  DataTablePagination,
} from "../data-table-root";

type Props<TData> = {
  table: ReactTable<TData>;
  /** All the rows the query matched, across pages. */
  count: number;
  /** The card brings its own link, switch and menu. */
  renderCard: (row: Row<TData>) => ReactNode;
  commands?: BulkCommand[];
  /** The active search or filters matched nothing. */
  noResults?: boolean;
};

/**
 * A list's rows as a grid of cards on every screen size, for short lists of
 * things with a face and a state (Agent, Kênh). It sits on the page ground
 * under the list's header card; paging shows only when there is a next page.
 */
export const DataTableGrid = <TData,>({
  table,
  count,
  renderCard,
  commands,
  noResults = false,
}: Props<TData>) => {
  const { pageIndex, pageSize } = table.getState().pagination;
  const pageCount = table.getPageCount();

  if (noResults) {
    return <NoResults className="min-h-[400px]" />;
  }

  return (
    <>
      {/* Padded and pulled back so the cards' shadow borders aren't clipped. */}
      <ul className="-m-1 grid grid-cols-1 gap-3 p-1 sm:grid-cols-2 xl:grid-cols-3">
        {table.getRowModel().rows.map((row) => (
          <li key={row.id} className="flex">
            {renderCard(row)}
          </li>
        ))}
      </ul>
      {/* Also past the last page (a stale ?page= link), so there's a way back. */}
      {(pageCount > 1 || pageIndex > 0) && (
        <DataTablePagination
          canNextPage={table.getCanNextPage()}
          canPreviousPage={table.getCanPreviousPage()}
          nextPage={table.nextPage}
          previousPage={table.previousPage}
          count={count}
          pageIndex={pageIndex}
          pageCount={pageCount}
          pageSize={pageSize}
        />
      )}
      {commands && commands.length > 0 && (
        <DataTableCommandBar table={table} commands={commands} />
      )}
    </>
  );
};
