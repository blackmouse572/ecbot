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
const featureFlags = vi.hoisted(() => ({
  customerSources: true,
}));
vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({
    flags: featureFlags,
    isLoading: false,
    isError: false,
  }),
}));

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
  sourceSearches: [] as Array<string | undefined>,
}));

const tet = { id: "src-1", name: "Tờ rơi Tết", code: "tet" };
// Past the first page of sources, found by its code.
const fair = { id: "src-9", name: "Hội chợ", code: "hc26" };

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

vi.mock("@/hooks/api/tracked-links", () => ({
  trackedLinkListQueryOptions: (
    workspace: string,
    params: { search?: string },
  ) => ({
    queryKey: ["tracked-links", workspace, params],
    queryFn: () => {
      state.sourceSearches.push(params.search);

      return Promise.resolve({
        data: params.search === fair.code ? [fair] : [tet],
      });
    },
  }),
  useTrackedLink: (_workspace: string, id: string) => ({
    link: id === fair.id ? fair : undefined,
  }),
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
    state.sourceSearches = [];
    featureFlags.customerSources = true;
  });

  it("hides the first source column and never loads sources while the flag is off", () => {
    featureFlags.customerSources = false;
    renderTable();

    expect(screen.getByText("Lan Anh")).toBeInTheDocument();
    expect(screen.queryByText("First source")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Tờ rơi Tết, KOL Minh Thư"),
    ).not.toBeInTheDocument();
    expect(state.sourceSearches).toEqual([]);
  });

  it("ignores a source in the URL while the flag is off", () => {
    featureFlags.customerSources = false;
    renderTable("/acme/customers?source=src-1");

    expect(state.lastQuery).toMatchObject({ source: undefined });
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

  it("filters by first source from the URL", () => {
    renderTable("/acme/customers?source=src-1");

    expect(state.lastQuery).toMatchObject({ source: "src-1" });
  });

  it("searches every source on the server from the Nguồn picker", async () => {
    renderTable("/acme/customers?source=src-1");

    await userEvent.click(await screen.findByText("Tờ rơi Tết"));
    // Hidden to queries: jsdom has no layout, so Radix sees it detached.
    const picker = await screen.findByRole("dialog", { hidden: true });
    await userEvent.type(within(picker).getByPlaceholderText("Search"), "hc26");

    // The name does not contain the code, so only the server could match it.
    expect(await screen.findByText("Hội chợ")).toBeInTheDocument();
    expect(state.sourceSearches).toContain("hc26");
  });

  it("names a picked source that is not on the first page", async () => {
    renderTable("/acme/customers?source=src-9");

    await waitFor(() => expect(state.sourceSearches).toEqual([undefined]));
    expect(screen.getByText("Hội chợ")).toBeInTheDocument();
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
