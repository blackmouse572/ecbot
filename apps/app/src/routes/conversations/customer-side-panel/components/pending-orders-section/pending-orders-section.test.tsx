import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  confirm: vi.fn(),
  cancel: vi.fn(),
  pending: [] as unknown[],
  canUpdate: true,
}));

vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      action === "update" && subject === "ORDER" && api.canUpdate,
  }),
}));

const order = (overrides = {}) => ({
  id: "o-bot",
  code: "DH-0042",
  customerId: "c-1",
  status: "PENDING",
  source: "BOT",
  needsReview: false,
  total: 22500000,
  currency: "VND",
  orderedAt: "2026-12-23T02:56:00.000Z",
  note: null,
  items: [
    {
      id: "i-1",
      name: "Hộp quà Phúc Lộc",
      quantity: 20,
      price: 1125000,
      productGroupId: null,
      productGroupName: null,
    },
  ],
  ...overrides,
});

vi.mock("@/hooks/api/orders", () => ({
  useOrders: (_workspace: string, query: { status: string }) => ({
    orders: query.status === "PENDING" ? api.pending : [],
    count: query.status === "PENDING" ? api.pending.length : 0,
    isLoading: false,
  }),
  useConfirmOrder: () => ({ mutateAsync: api.confirm, isPending: false }),
  useCancelOrder: () => ({ mutateAsync: api.cancel, isPending: false }),
}));

import { PendingOrdersSection } from "./pending-orders-section";

const renderSection = () =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={["/ws/conversations/conv-1"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/conversations/:id"
            element={<PendingOrdersSection customerId="c-1" />}
          />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>,
  );

describe("PendingOrdersSection", () => {
  beforeEach(() => {
    api.confirm.mockReset();
    api.cancel.mockReset();
    api.pending = [];
    api.canUpdate = true;
  });

  it("shows nothing while no order waits", () => {
    const { container } = renderSection();

    expect(container).toBeEmptyDOMElement();
  });

  it("lists every waiting order under one title with the count", () => {
    api.pending = [
      order(),
      order({
        id: "o-chat",
        code: "DH-0043",
        source: "CHAT",
        note: "ok chị lấy 2 hộp",
      }),
    ];
    renderSection();

    const section = screen.getByRole("region", { name: "Orders to confirm" });
    expect(within(section).getByText("2")).toBeTruthy();
    expect(within(section).getByText("DH-0042")).toBeTruthy();
    expect(within(section).getByText("Bot took order")).toBeTruthy();
    expect(within(section).getByText("Hộp quà Phúc Lộc ×20")).toBeTruthy();
    expect(within(section).getByText(/22,500,000/)).toBeTruthy();
    // Ecbot's guess keeps its own card, to confirm or dismiss.
    expect(within(section).getByText("Maybe bought")).toBeTruthy();
    expect(within(section).getByText("ok chị lấy 2 hộp")).toBeTruthy();
  });

  it("confirms a bot order, opens it to edit, and cancels from the menu", async () => {
    api.pending = [order()];
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole("button", { name: "Close order" }));
    await waitFor(() => expect(api.confirm).toHaveBeenCalled());

    expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute(
      "href",
      "/ws/orders/o-bot/edit",
    );

    await user.click(screen.getByRole("button", { name: "More actions" }));
    expect(
      await screen.findByRole("menuitem", { name: "Cancel order" }),
    ).toBeTruthy();
  });

  it("shows the order without actions to a member who can't change orders", () => {
    api.pending = [order()];
    api.canUpdate = false;
    renderSection();

    expect(screen.getByText("DH-0042")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close order" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
  });
});
