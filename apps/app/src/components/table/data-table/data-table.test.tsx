import { render, screen } from "@testing-library/react";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { _DataTable } from "./data-table";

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
