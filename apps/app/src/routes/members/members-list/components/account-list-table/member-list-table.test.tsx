import i18n from "@/i18n";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const members = vi.hoisted(() => ({ count: 3 }));
const query = vi.hoisted(() => ({ raw: {} as Record<string, string> }));

vi.mock("@/hooks/api", () => ({
  useMe: () => ({ user: { id: "me" } }),
  useWorkspaceMembers: () => ({
    members: [],
    count: members.count,
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/use-data-table", () => ({
  useDataTable: () => ({ table: {} }),
}));
vi.mock("@/components/table/data-table", () => ({
  _DataTable: ({
    search,
    filters,
  }: {
    search?: boolean;
    filters?: unknown[];
  }) => (
    <div>
      {search && <input aria-label="search" />}
      {!!filters?.length && <button>filters</button>}
    </div>
  ),
}));
vi.mock("./hooks", () => ({
  MEMBERS_PAGE_SIZE: 20,
  useMemberColumns: () => [],
  useMemberTableFilters: () => [{ key: "role" }],
  useMemberTableQuery: () => ({ raw: query.raw, searchParams: {} }),
}));
vi.mock("../member-invite-dialog", () => ({ MemberInviteDialog: () => null }));

import { MemberListTable } from "./member-list-table";

const renderTable = () =>
  render(
    <MemoryRouter>
      <MemberListTable />
    </MemoryRouter>,
  );

describe("MemberListTable", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    members.count = 3;
    query.raw = {};
  });
  afterEach(() => vi.clearAllMocks());

  it("keeps search and filters away from a small team", () => {
    renderTable();
    expect(screen.queryByLabelText("search")).not.toBeInTheDocument();
    expect(screen.queryByText("filters")).not.toBeInTheDocument();
  });

  it("shows search and filters once the team passes 10 people", () => {
    members.count = 11;
    renderTable();
    expect(screen.getByLabelText("search")).toBeInTheDocument();
    expect(screen.getByText("filters")).toBeInTheDocument();
  });

  // The role page links here with ?role=; its chip must stay so it can be cleared.
  it("keeps them while a filter narrows a small list", () => {
    query.raw = { role: "r1" };
    members.count = 1;
    renderTable();
    expect(screen.getByText("filters")).toBeInTheDocument();
  });
});
