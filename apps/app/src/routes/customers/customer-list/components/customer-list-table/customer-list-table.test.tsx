import { TooltipProvider } from "@medusajs/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@/i18n";
import { afterEach, describe, expect, it, vi } from "vitest";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

type G = typeof globalThis & { ResizeObserver: typeof ResizeObserverMock };

(globalThis as G).ResizeObserver =
  (globalThis as G).ResizeObserver ?? ResizeObserverMock;

if (!HTMLElement.prototype.scroll) {
  HTMLElement.prototype.scroll = () => {};
}

// cmdk scrolls the active item into view; jsdom does not implement it.
Element.prototype.scrollIntoView = vi.fn();

// jsdom has no layout, so the real virtualizer measures zero rows.
vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * 32,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        size: 32,
        start: index * 32,
      })),
  }),
}));

const state = vi.hoisted(() => ({
  empty: false,
  lastQuery: undefined as unknown,
}));

const customers = [
  {
    id: "c-1",
    name: "Lan Anh",
    phone: "0909 123 456",
    email: "lan@example.com",
    createdAt: "2026-09-20T08:00:00Z",
    tagIds: ["tag-vip", "tag-call", "tag-bulk", "tag-gone"],
    marketing: {
      stage: "ASKED_PRICE",
      permission: "PENDING",
      permissionUntil: null,
      hostile: false,
      dormant: false,
      firstSource: {
        sourceId: "src-1",
        sourceName: "Tờ rơi Tết",
        codeName: "KOL Minh Thư",
        channel: "FACEBOOK_PAGE",
        at: "2026-09-20T08:00:00Z",
      },
    },
  },
  {
    id: "c-2",
    name: null,
    phone: null,
    email: null,
    createdAt: "2026-09-21T08:00:00Z",
    tagIds: [],
    marketing: {
      stage: "BOUGHT_ONCE",
      permission: "STOPPED",
      permissionUntil: null,
      hostile: true,
      dormant: true,
      firstSource: null,
    },
  },
];

vi.mock("@/hooks/api", () => ({
  useCustomers: (query: unknown) => {
    state.lastQuery = query;

    return {
      customers: state.empty ? [] : customers,
      count: state.empty ? 0 : customers.length,
      isLoading: false,
      isError: false,
      error: null,
    };
  },
}));

vi.mock("@/hooks/api/customer-tags", () => ({
  useCustomerTagList: () => ({
    tags: [
      { id: "tag-vip", name: "VIP", emoji: "⭐" },
      { id: "tag-call", name: "Call back" },
      { id: "tag-bulk", name: "Wholesale" },
    ],
  }),
}));

vi.mock("@/hooks/api/customer-arrivals", () => ({
  useCustomerArrivalReport: (_range: string, enabled: boolean) => ({
    report: enabled
      ? {
          rows: [
            {
              kind: "AD",
              key: "6045,tết",
              label: "Tết gift box",
              detail: {},
            },
          ],
        }
      : undefined,
  }),
}));

import { CustomerListTable } from "./customer-list-table";

const renderTable = (url = "/acme/customers") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route
              path="/:workspaceSlug/customers"
              element={<CustomerListTable />}
            />
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );

describe("CustomerListTable", () => {
  afterEach(() => {
    state.empty = false;
  });

  it("lists the customers the bot collected, with their contact details", () => {
    renderTable();

    expect(screen.getByText("Lan Anh")).toBeInTheDocument();
    expect(screen.getByText("0909 123 456")).toBeInTheDocument();
    // The same on every row, so the list leaves email out.
    expect(screen.queryByText("lan@example.com")).not.toBeInTheDocument();
    expect(screen.getByText("Unnamed customer")).toBeInTheDocument();
  });

  it("sorts by the last message unless the URL says otherwise", () => {
    renderTable();
    expect(state.lastQuery).toMatchObject({
      orderBy: undefined,
      orderDirection: undefined,
    });
  });

  it("sorts with the sort button, never from a column title", async () => {
    renderTable();

    expect(document.querySelector("[aria-sort]")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Sort" }));

    expect(
      screen.getByRole("menuitemradio", { name: "Last message" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitemradio", { name: "Name" }),
    ).toBeInTheDocument();
  });

  it("sorts by name from the URL", () => {
    renderTable("/acme/customers?order=name");
    expect(state.lastQuery).toMatchObject({
      orderBy: "name",
      orderDirection: "ASC",
    });
  });

  it("searches with the query in the URL, a page at a time", () => {
    renderTable("/acme/customers?search=lan&page=2");

    expect(state.lastQuery).toMatchObject({
      search: "lan",
      page: 2,
      perPage: 20,
    });
  });

  it("shows each customer's stage", () => {
    renderTable();

    expect(screen.getByText("Asked price")).toBeInTheDocument();
    // Inactive shows over the stage.
    expect(screen.getByText("Inactive")).toBeInTheDocument();
  });

  it("filters by stage, permission and dormant from the URL", () => {
    renderTable(
      "/acme/customers?stage=NEW,ASKED_PRICE&permission=GRANTED&dormant=false",
    );

    expect(state.lastQuery).toMatchObject({
      stage: "NEW,ASKED_PRICE",
      permission: "GRANTED",
      dormant: false,
    });
  });

  it("ignores an old Nguồn source in the URL", () => {
    renderTable("/acme/customers?source=src-1");

    expect(state.lastQuery).not.toHaveProperty("source");
  });

  it("filters by the kinds customers came from", () => {
    renderTable("/acme/customers?arrival=AD,WEBSITE");

    expect(state.lastQuery).toMatchObject({ arrival: "AD,WEBSITE" });
  });

  it("filters by the Khách đến từ row that opened the list, named", () => {
    // The key's comma stays escaped, so the filter keeps one value.
    renderTable(
      `/acme/customers?arrivalSource=${encodeURIComponent(
        `AD:${encodeURIComponent("6045,tết")}`,
      )}`,
    );

    expect(state.lastQuery).toMatchObject({ arrivalSource: "AD:6045,tết" });
    expect(screen.getByText("Tết gift box")).toBeInTheDocument();
  });

  it("shows each customer's first tag and counts the rest", () => {
    renderTable();

    expect(screen.getByText("Tags")).toBeInTheDocument();
    expect(screen.getByText("⭐ VIP")).toBeInTheDocument();
    expect(screen.queryByText("Call back")).not.toBeInTheDocument();
    // A tag missing from the workspace list (deleted) is not counted.
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(screen.queryByText("Wholesale")).not.toBeInTheDocument();
  });

  it("filters by tags from the URL", () => {
    renderTable("/acme/customers?tag=tag-vip,tag-call");

    expect(state.lastQuery).toMatchObject({ tag: "tag-vip,tag-call" });
  });

  it("offers the workspace tags in the Tags filter", async () => {
    renderTable("/acme/customers?tag=tag-bulk");

    await userEvent.click(await screen.findByText("Wholesale"));
    const picker = await screen.findByRole("dialog", { hidden: true });
    expect(within(picker).getByText("⭐ VIP")).toBeInTheDocument();
    expect(within(picker).getByText("Call back")).toBeInTheDocument();
  });

  it("says so when there are no customers yet", () => {
    state.empty = true;
    renderTable();

    expect(screen.getByText("No customers yet")).toBeInTheDocument();
  });
});
