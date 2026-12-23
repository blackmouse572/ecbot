import "@/i18n";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  confirm: vi.fn(),
  pending: [] as unknown[],
  canUpdate: true,
  ordersOn: true,
}));

const order = (overrides = {}) => ({
  id: "o-bot",
  code: "DH-0042",
  status: "PENDING",
  source: "BOT",
  needsReview: false,
  total: 22500000,
  currency: "VND",
  orderedAt: "2026-12-23T02:56:00.000Z",
  items: [{ id: "i-1", name: "Hộp quà Phúc Lộc", quantity: 20, price: 1 }],
  ...overrides,
});

vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      subject === "ORDER" && (action === "read" || api.canUpdate),
  }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ enabled: api.ordersOn }),
  useOrders: (_w: string, _q: unknown, options?: { enabled?: boolean }) =>
    options?.enabled === false
      ? { orders: [], count: 0 }
      : { orders: api.pending, count: api.pending.length },
  useConfirmOrder: () => ({ mutateAsync: api.confirm, isPending: false }),
  useCancelOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { PinnedOrder } from "./pinned-order";

const renderPin = () =>
  render(
    <MemoryRouter initialEntries={["/ws/conversations/conv-1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/conversations/:id"
          element={<PinnedOrder customerId="c-1" />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("PinnedOrder", () => {
  beforeEach(() => {
    api.confirm.mockReset();
    api.pending = [];
    api.canUpdate = true;
    api.ordersOn = true;
  });

  it("shows nothing while no order waits", () => {
    const { container } = renderPin();

    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing while the shop has orders turned off", () => {
    api.pending = [order()];
    api.ordersOn = false;
    const { container } = renderPin();

    expect(container).toBeEmptyDOMElement();
  });

  it("pins the waiting order above the composer, to open or close", async () => {
    api.pending = [order()];
    const user = userEvent.setup();
    renderPin();

    const link = screen.getByRole("link", { name: /DH-0042/ });
    expect(link).toHaveAttribute("href", "/ws/orders/o-bot");
    expect(link).toHaveTextContent(/22,500,000/);
    expect(screen.getByText("To close · Hộp quà Phúc Lộc ×20")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Close order" }));
    await waitFor(() => expect(api.confirm).toHaveBeenCalled());
  });

  it("says how many more wait, and leaves out Chốt đơn for a member who can't", () => {
    api.pending = [order(), order({ id: "o-2", code: "DH-0043" })];
    api.canUpdate = false;
    renderPin();

    expect(screen.getByRole("link", { name: /DH-0042/ })).toHaveTextContent(
      "+1",
    );
    expect(screen.queryByRole("button", { name: "Close order" })).toBeNull();
  });
});
