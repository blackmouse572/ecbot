import { render, screen } from "@testing-library/react";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key} ${JSON.stringify(options)}` : key,
    i18n: { language: "vi" },
  }),
}));

import { useDataTable } from "@/hooks/use-data-table";
import { _DataTable } from "./data-table";
import { DataTableQuery } from "./data-table-query";

const EmptyTable = ({
  queryObject,
}: {
  queryObject: Record<string, unknown>;
}) => {
  const table = useReactTable({
    data: [],
    columns: [],
    getCoreRowModel: getCoreRowModel(),
  });
  return (
    <_DataTable
      table={table}
      columns={[]}
      count={0}
      pageSize={10}
      queryObject={queryObject}
      noRecords={{ title: "Nothing yet" }}
    />
  );
};

const renderEmpty = (queryObject: Record<string, unknown>) =>
  render(<EmptyTable queryObject={queryObject} />, { wrapper: MemoryRouter });

describe("_DataTable empty state", () => {
  beforeAll(() => {
    // jsdom has no Element.scroll; the table root scrolls on page change.
    Element.prototype.scroll = vi.fn();
  });

  it("treats pagination and sorting params as no query", () => {
    renderEmpty({
      page: "2",
      perPage: "20",
      order: "-createdAt",
      orderBy: "name",
      orderDirection: "ASC",
    });

    expect(screen.getByText("Nothing yet")).toBeInTheDocument();
  });

  it("does not show the no-records state while a search is active", () => {
    renderEmpty({ q: "acme" });

    expect(screen.queryByText("Nothing yet")).not.toBeInTheDocument();
  });
});

type Row = { id: string; name: string };

const NamesTable = () => {
  const table = useReactTable<Row>({
    data: [{ id: "1", name: "Lan" }],
    columns: [
      { id: "name", header: "Name", cell: ({ row }) => row.original.name },
    ],
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
  });
  return (
    <_DataTable
      table={table}
      columns={[{ id: "name" }]}
      count={1}
      pageSize={10}
      navigateTo={(row) => `/people/${row.original.id}`}
      renderCard={(row) => <span>card {row.original.name}</span>}
    />
  );
};

describe("_DataTable on a phone", () => {
  const setPhone = (matches: boolean) => {
    window.matchMedia = vi.fn().mockReturnValue({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as never;
  };

  beforeAll(() => {
    Element.prototype.scroll = vi.fn();
  });

  it("shows each row as a linked card", () => {
    setPhone(true);
    render(<NamesTable />, { wrapper: MemoryRouter });

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("link", { name: "card Lan" })).toHaveAttribute(
      "href",
      "/people/1",
    );
  });

  it("keeps the table on a wider screen", () => {
    setPhone(false);
    render(<NamesTable />, { wrapper: MemoryRouter });

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("card Lan")).toBeNull();
  });
});

const PagedTable = ({ count }: { count: number }) => {
  const rows = Array.from({ length: Math.min(count, 10) }, (_, index) => ({
    id: String(index),
    name: `Khách ${index}`,
  }));
  const columns = [
    {
      id: "name",
      header: "Name",
      cell: ({ row }: { row: { original: Row } }) => row.original.name,
    },
  ];
  const { table } = useDataTable({
    data: rows,
    columns,
    count,
    enablePagination: true,
    pageSize: 10,
    getRowId: (row) => row.id,
  });

  return (
    <_DataTable
      table={table}
      columns={columns}
      count={count}
      pageSize={10}
      pagination
    />
  );
};

describe("_DataTable pager", () => {
  beforeAll(() => {
    Element.prototype.scroll = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as never;
  });

  it("has no pager when every row fits on one page", () => {
    render(<PagedTable count={4} />, { wrapper: MemoryRouter });

    expect(screen.getByText("Khách 3")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "general.next" })).toBeNull();
  });

  it("counts the rows in words, without a dash", () => {
    render(<PagedTable count={21} />, { wrapper: MemoryRouter });

    expect(
      screen.getByText('general.range {"from":"1","to":"10","count":"21"}'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('general.pageOf {"page":"1","pages":"3"}'),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "general.next" })).toBeEnabled();
  });
});

describe("DataTableQuery", () => {
  it("draws no bar when the list has nothing to search, sort or filter", () => {
    const { container } = render(<DataTableQuery prefix="maybe" />, {
      wrapper: MemoryRouter,
    });

    expect(container).toBeEmptyDOMElement();
  });
});
