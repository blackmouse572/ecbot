import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { TooltipProvider } from "@medusajs/ui";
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
const lists = vi.hoisted(() => ({
  bySource: {} as Record<string, unknown[]>,
  closed: [] as unknown[],
}));

vi.mock("@/hooks/api/nav-counts", () => ({ useNavCounts: () => counts }));
vi.mock("@/hooks/api/product-groups", () => ({
  useProductGroups: () => ({ groups: [] }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrders: (_ws: string, query: { status: string; source?: string }) => {
    const orders =
      query.status === "CONFIRMED"
        ? lists.closed
        : (lists.bySource[query.source ?? ""] ?? []);

    return { orders, count: orders.length, isLoading: false, isError: false };
  },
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
    <HelmetProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/lumi/orders" element={<OrderList />}>
              <Route path=":orderId" element={<p>drawer</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </HelmetProvider>,
  );

describe("OrderList", () => {
  afterEach(() => {
    lists.bySource = {};
    lists.closed = [];
    counts.pendingOrders = 2;
    vi.clearAllMocks();
  });

  it("opens on Chờ chốt with the bot's orders above Ecbot's guesses", async () => {
    lists.bySource = {
      "BOT,MANUAL,IMPORT": [order({ id: "o1", customerName: "Ngô An" })],
      CHAT: [order({ id: "o2", source: "CHAT", customerName: "Hà My" })],
    };
    confirm.mockResolvedValue({});

    renderAt("/lumi/orders");

    const rows = screen.getAllByRole("row").map((row) => row.textContent);
    const bot = rows.findIndex((text) => text?.includes("Ngô An"));
    const guessHeader = rows.findIndex((text) =>
      text?.includes("orders.pending.maybeHint"),
    );
    const guess = rows.findIndex((text) => text?.includes("Hà My"));
    expect(bot).toBeGreaterThan(0);
    expect(guessHeader).toBeGreaterThan(bot);
    expect(guess).toBeGreaterThan(guessHeader);

    const botRow = screen.getAllByRole("row")[bot];
    await userEvent.click(
      within(botRow).getByRole("button", { name: /orders.actions.confirm/ }),
    );
    expect(confirm).toHaveBeenCalled();
    // Chốt đơn works in place: the row's link does not open the drawer.
    expect(screen.queryByText("drawer")).toBeNull();
  });

  it("opens on Đã chốt when nothing waits, grouping orders by day", () => {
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

    expect(screen.getByText("orders.list.today")).toBeTruthy();
    expect(screen.getByText("orders.list.yesterday")).toBeTruthy();
    expect(
      screen.getByText("orders.list.dayCount:2", { exact: false }),
    ).toBeTruthy();
  });

  it("opens the order a notification links to", () => {
    renderAt("/lumi/orders?order=o9");

    expect(screen.getByText("drawer")).toBeTruthy();
  });
});
