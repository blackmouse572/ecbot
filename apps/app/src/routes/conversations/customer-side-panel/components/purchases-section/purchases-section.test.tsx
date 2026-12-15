import "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  confirm: vi.fn(),
  dismiss: vi.fn(),
  create: vi.fn(),
}));

const purchase = (status: string, overrides = {}) => ({
  id: `o-${status}`,
  code: `DH-${status}`,
  customerId: "c-1",
  status,
  source: "CHAT",
  total: 690000,
  currency: "VND",
  orderedAt: "2026-10-02T08:00:00.000Z",
  note: null,
  items: [
    {
      id: "i-1",
      name: "2 hộp kem chống nắng",
      quantity: 1,
      productGroupId: "g-1",
      productGroupName: "Chống nắng",
    },
  ],
  ...overrides,
});

vi.mock("@/hooks/api/orders", () => ({
  useCustomerOrderSummary: () => ({
    summary: {
      confirmedOrders: 3,
      totalSpent: 2430000,
      lastOrderedAt: "2026-10-02T08:00:00.000Z",
    },
  }),
  useOrders: (_workspace: string, query: { status: string }) =>
    query.status === "PENDING"
      ? {
          orders: [
            purchase("PENDING", {
              note: "ok chị lấy 2 hộp, chuyển khoản qua Zalo",
            }),
          ],
          count: 1,
          isLoading: false,
        }
      : {
          orders: [
            purchase("CONFIRMED"),
            purchase("CONFIRMED", {
              id: "o-manual",
              source: "MANUAL",
              total: 0,
              items: [],
            }),
          ],
          count: 2,
          isLoading: false,
        },
  useConfirmOrder: () => ({ mutateAsync: api.confirm, isPending: false }),
  useCancelOrder: () => ({ mutateAsync: api.dismiss, isPending: false }),
  useCreateOrder: () => ({ mutateAsync: api.create, isPending: false }),
}));

vi.mock("@/hooks/api/product-groups", () => ({
  useProductGroups: () => ({
    groups: [{ id: "g-1", name: "Chống nắng" }],
  }),
}));

import { PurchasesSection } from "./purchases-section";

const renderSection = () =>
  render(
    <MemoryRouter initialEntries={["/ws/conversations/conv-1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/conversations/:id"
          element={<PurchasesSection customerId="c-1" />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("PurchasesSection", () => {
  beforeEach(() => {
    api.confirm.mockReset();
    api.dismiss.mockReset();
    api.create.mockReset();
  });

  it("sums the purchases and lists each with its group, amount and source", () => {
    renderSection();

    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText(/2,430,000/)).toBeTruthy();
    expect(screen.getByText(/690,000/)).toBeTruthy();
    expect(screen.getByText("Ecbot read the chat")).toBeTruthy();
    expect(screen.getByText("No product group")).toBeTruthy();
    expect(screen.getByText("No amount")).toBeTruthy();
    expect(screen.getByText("Added by staff")).toBeTruthy();
  });

  it("shows the chat line of a maybe purchase, to confirm or dismiss", async () => {
    renderSection();

    expect(screen.getByText("Maybe bought")).toBeTruthy();
    expect(
      screen.getByText("ok chị lấy 2 hộp, chuyển khoản qua Zalo"),
    ).toBeTruthy();
    expect(
      screen.getByText("Ecbot read the chat: 2 hộp kem chống nắng"),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api.confirm).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Not a purchase" }));
    await waitFor(() => expect(api.dismiss).toHaveBeenCalled());
  });

  it("adds a purchase dated today, with no group or amount needed", async () => {
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "Add purchase" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    const body = api.create.mock.calls[0][0];
    expect(body).toMatchObject({
      customerId: "c-1",
      items: [],
      status: "CONFIRMED",
    });
    expect(body.total).toBeUndefined();
    expect(new Date(body.orderedAt).toDateString()).toBe(
      new Date().toDateString(),
    );
  });

  it("adds the amount typed in", async () => {
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "Add purchase" }));
    fireEvent.change(await screen.findByRole("textbox", { name: "Amount" }), {
      target: { value: "350.000" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(api.create).toHaveBeenCalled());
    expect(api.create.mock.calls[0][0].total).toBe(350000);
  });
});
