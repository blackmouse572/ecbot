import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { TooltipProvider } from "@medusajs/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

// jsdom doesn't implement Element.scroll; the DataTable calls it on paging.
if (!HTMLElement.prototype.scroll) {
  HTMLElement.prototype.scroll = () => {};
}

const confirm = vi.fn();
const cancel = vi.fn();
const counts = vi.hoisted(() => ({ pendingOrders: 2 }));
const settings = vi.hoisted(() => ({ enabled: true }));
const screenSize = vi.hoisted(() => ({ phone: false }));
const lists = vi.hoisted(() => ({
  bySource: {} as Record<string, unknown[]>,
  // Totals past one page, by source; the default is the rows given.
  totals: {} as Record<string, number>,
  closed: [] as unknown[],
  pages: [] as { source?: string; page?: number }[],
}));

vi.mock("@/hooks/api/nav-counts", () => ({
  navCountsQueryOptions: () => ({
    queryKey: ["nav-counts"],
    queryFn: () => counts,
  }),
}));
vi.mock("@/hooks/api/product-groups", () => ({
  useProductGroups: () => ({ groups: [] }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@repo/auth", () => ({
  useAbility: () => ({ can: () => true }),
}));
vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => screenSize.phone,
}));
// The real menu opens in a portal; a flat list is enough to see its items.
vi.mock("@repo/ui/common-components", () => ({
  ActionMenu: ({ groups }: { groups: { actions: { label: string }[] }[] }) => (
    <div role="menu">
      {groups
        .flatMap((group) => group.actions)
        .map((action) => (
          <span key={action.label} role="menuitem">
            {action.label}
          </span>
        ))}
    </div>
  ),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrders: (
    _ws: string,
    query: { status: string; source?: string; page?: number },
  ) => {
    lists.pages.push({ source: query.source, page: query.page });
    const orders =
      query.status === "CONFIRMED"
        ? lists.closed
        : (lists.bySource[query.source ?? ""] ?? []);

    const count = lists.totals[query.source ?? ""] ?? orders.length;

    return { orders, count, isLoading: false, isError: false };
  },
  useOrderSettings: () => ({ enabled: settings.enabled }),
  // Waiting orders and guesses page on their own.
  useConfirmOrder: () => ({ mutateAsync: confirm, isPending: false }),
  useCancelOrder: () => ({ mutateAsync: cancel, isPending: false }),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { count?: number; code?: string }) =>
      opts?.count !== undefined ? `${key}:${opts.count}` : key,
    i18n: { language: "vi" },
  }),
}));

import { OrderList } from "./order-list";

const order = (
  overrides: Partial<OrderGetResponseDto>,
): OrderGetResponseDto => ({
  id: "o1",
  code: "DH-0001",
  customerId: "c1",
  customerName: "Ngô An",
  total: 150000,
  currency: "VND",
  status: "PENDING",
  source: "BOT",
  orderedAt: new Date().toISOString(),
  deliveryStatus: "NOT_DELIVERED",
  needsReview: false,
  items: [{ id: "i1", name: "Serum", quantity: 1, unitPrice: 150000 }],
  createdAt: new Date().toISOString(),
  ...overrides,
});

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HelmetProvider>
        <TooltipProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/lumi/orders" element={<OrderList />}>
                <Route path=":orderId" element={<p>drawer</p>} />
              </Route>
              <Route path="/lumi/product-groups" element={<p>groups</p>} />
            </Routes>
          </MemoryRouter>
        </TooltipProvider>
      </HelmetProvider>
    </QueryClientProvider>,
  );

describe("OrderList", () => {
  afterEach(() => {
    lists.bySource = {};
    lists.totals = {};
    lists.closed = [];
    lists.pages = [];
    counts.pendingOrders = 2;
    settings.enabled = true;
    screenSize.phone = false;
    vi.clearAllMocks();
  });

  it("opens on Chờ chốt with the bot's orders above Ecbot's guesses", async () => {
    lists.bySource = {
      "BOT,MANUAL,IMPORT": [order({ id: "o1", customerName: "Ngô An" })],
      CHAT: [order({ id: "o2", source: "CHAT", customerName: "Hà My" })],
    };
    confirm.mockResolvedValue({});

    renderAt("/lumi/orders");
    await screen.findByText("Ngô An");

    const text = document.body.textContent ?? "";
    const bot = text.indexOf("Ngô An");
    const guessHeader = text.indexOf("orders.pending.maybeHint");
    const guess = text.indexOf("Hà My");
    expect(bot).toBeGreaterThan(-1);
    expect(guessHeader).toBeGreaterThan(bot);
    expect(guess).toBeGreaterThan(guessHeader);

    const rows = screen.getAllByRole("row");
    const botRow = rows.find((row) => row.textContent?.includes("Ngô An"))!;
    await userEvent.click(
      within(botRow).getByRole("button", { name: /orders.actions.confirm/ }),
    );
    expect(confirm).toHaveBeenCalled();
    // Chốt đơn works in place: the row's link does not open the drawer.
    expect(screen.queryByText("drawer")).toBeNull();
  });

  it("lines Ecbot's guesses up under the bot's orders, without a second header", async () => {
    lists.bySource = {
      "BOT,MANUAL,IMPORT": [order({ id: "o1", customerName: "Ngô An" })],
      CHAT: [order({ id: "o2", source: "CHAT", customerName: "Hà My" })],
    };

    renderAt("/lumi/orders");
    await screen.findByText("Hà My");

    expect(
      screen.getAllByRole("columnheader", { name: "orders.columns.customer" }),
    ).toHaveLength(1);
  });

  // Review on #920: a ?page=2 left from when the list was longer would load
  // an empty page into the shared table, with no pager to go back.
  it("starts both lists from page 1 once they share one table", async () => {
    lists.bySource = {
      "BOT,MANUAL,IMPORT": [order({ id: "o1", customerName: "Ngô An" })],
      CHAT: [order({ id: "o2", source: "CHAT", customerName: "Hà My" })],
    };

    renderAt("/lumi/orders?page=2&maybe_page=3");
    await screen.findByText("Hà My");

    const last = (source: string) =>
      lists.pages.filter((query) => query.source === source).at(-1);
    expect(last("BOT,MANUAL,IMPORT")?.page).toBe(1);
    expect(last("CHAT")?.page).toBe(1);
  });

  it("pages each list on its own once one runs past a page", async () => {
    lists.bySource = {
      "BOT,MANUAL,IMPORT": [order({ id: "o1", customerName: "Ngô An" })],
      CHAT: [order({ id: "o2", source: "CHAT", customerName: "Hà My" })],
    };
    lists.totals = { "BOT,MANUAL,IMPORT": 25 };

    renderAt("/lumi/orders");
    await screen.findByText("Hà My");

    expect(
      screen.getAllByRole("columnheader", { name: "orders.columns.customer" }),
    ).toHaveLength(2);
    expect(
      screen.getAllByRole("button", { name: "general.next" }),
    ).toHaveLength(1);
  });

  it("keeps Thêm đơn on a phone and moves Nhập từ file into ⋯", async () => {
    screenSize.phone = true;
    lists.bySource = {
      "BOT,MANUAL,IMPORT": [order({ id: "o1", customerName: "Ngô An" })],
    };

    renderAt("/lumi/orders");
    await screen.findByText("Ngô An");

    expect(
      screen.getByRole("link", { name: /orders.create/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /orders.importFile/ }),
    ).toBeNull();
    expect(
      screen.getByRole("menuitem", { name: "orders.importFile" }),
    ).toBeInTheDocument();
  });

  it("opens on Đã chốt when nothing waits, grouping orders by day", async () => {
    counts.pendingOrders = 0;
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    lists.closed = [
      order({ id: "a", status: "CONFIRMED", total: 100000 }),
      order({ id: "b", status: "CONFIRMED", total: 50000 }),
      order({
        id: "c",
        status: "CONFIRMED",
        orderedAt: yesterday.toISOString(),
      }),
    ];

    renderAt("/lumi/orders");

    expect(await screen.findByText("orders.list.today")).toBeTruthy();
    expect(screen.getByText("orders.list.yesterday")).toBeTruthy();
    expect(
      screen.getByText("orders.list.dayCount:2", { exact: false }),
    ).toBeTruthy();
  });

  it("opens the order a notification links to", () => {
    renderAt("/lumi/orders?order=o9");

    expect(screen.getByText("drawer")).toBeTruthy();
  });

  it("goes to Nhóm hàng while order management is off, even from a link", () => {
    settings.enabled = false;
    renderAt("/lumi/orders?order=o9");

    expect(screen.getByText("groups")).toBeTruthy();
  });
});
