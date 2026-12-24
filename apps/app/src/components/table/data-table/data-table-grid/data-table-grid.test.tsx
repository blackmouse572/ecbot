import { render, screen } from "@testing-library/react";
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { count?: number }) =>
      values?.count === undefined ? key : `${key}:${values.count}`,
    i18n: { language: "vi" },
  }),
}));

import { DataTableGrid } from "./data-table-grid";

type Item = { id: string; name: string };

const items = (n: number): Item[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${i}`, name: `Item ${i}` }));

const Grid = ({
  data,
  count = data.length,
  selected = {},
  noResults = false,
  pageIndex = 0,
}: {
  data: Item[];
  count?: number;
  selected?: Record<string, boolean>;
  noResults?: boolean;
  pageIndex?: number;
}) => {
  const table = useReactTable({
    data,
    columns: [],
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    pageCount: Math.ceil(count / 2),
    state: {
      pagination: { pageIndex, pageSize: 2 },
      rowSelection: selected,
    },
    enableRowSelection: true,
  });

  return (
    <DataTableGrid
      table={table}
      count={count}
      noResults={noResults}
      renderCard={(row) => <p>{row.original.name}</p>}
      commands={[
        { label: "Delete", shortcut: "d", action: () => Promise.resolve() },
      ]}
    />
  );
};

describe("DataTableGrid", () => {
  it("shows one card per row in a list", () => {
    render(<Grid data={items(2)} />, { wrapper: MemoryRouter });

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Item 1")).toBeInTheDocument();
  });

  it("leaves pagination out when everything fits on one page", () => {
    render(<Grid data={items(2)} />, { wrapper: MemoryRouter });

    expect(screen.queryByText("general.next")).not.toBeInTheDocument();
  });

  it("pages through when there is more than one page", () => {
    render(<Grid data={items(2)} count={5} />, { wrapper: MemoryRouter });

    expect(screen.getByText("general.next")).toBeInTheDocument();
  });

  // Review on #920: a stale ?page=2 after the list shrank needs a way back.
  it("keeps the pager on a page past the last one", () => {
    render(<Grid data={[]} count={2} pageIndex={1} />, {
      wrapper: MemoryRouter,
    });

    expect(screen.getByText("general.prev")).toBeInTheDocument();
    // Review on #927: no "3 đến 2 trong 2" or "2 / 1" on that page.
    expect(screen.queryByText(/general\.range/)).toBeNull();
    expect(screen.queryByText(/general\.pageOf/)).toBeNull();
  });

  it("says nothing matched instead of an empty grid", () => {
    render(<Grid data={[]} count={0} noResults />, { wrapper: MemoryRouter });

    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByText("general.noResultsTitle")).toBeInTheDocument();
  });

  it("offers the bulk commands once cards are picked", () => {
    render(<Grid data={items(2)} selected={{ "0": true }} />, {
      wrapper: MemoryRouter,
    });

    expect(screen.getByText("general.countSelected:1")).toBeInTheDocument();
    expect(screen.getByText("Delete")).toBeInTheDocument();
  });
});
