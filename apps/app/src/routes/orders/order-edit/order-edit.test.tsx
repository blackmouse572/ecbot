import "@/i18n";
import { Form } from "@repo/ui/common-components";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  updates: new Array<Record<string, unknown>>(),
  /** Errors the next order saves throw, one per call. */
  orderErrors: new Array<unknown>(),
  handleSuccess: vi.fn(),
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");

  return { ...actual, toast };
});

/** Ordered as 2 × 100.000 but billed 150.000: a total the shop typed. */
const order = {
  id: "o-1",
  code: "DH-0007",
  customerId: "c-ha",
  customerName: "Hà",
  total: 150000,
  currency: "VND",
  status: "CONFIRMED",
  source: "MANUAL",
  orderedAt: "2026-12-20T03:00:00.000Z",
  phone: "0901234567",
  address: "12 Lê Lợi, Huế",
  note: null,
  deliveryStatus: "NOT_DELIVERED",
  needsReview: false,
  items: [{ id: "i-1", name: "Serum C", quantity: 2, unitPrice: 100000 }],
  createdAt: "2026-12-20T03:00:00.000Z",
};

vi.mock("@/hooks/api/orders", () => ({
  useOrder: () => ({ order, isLoading: false, isError: false }),
  useOrderSettings: () => ({
    settings: { enabled: true, codePrefix: "DH", nextCode: "DH-0042" },
  }),
  useUpdateOrder: () => ({
    mutateAsync: async (body: Record<string, unknown>) => {
      const error = api.orderErrors.shift();

      if (error) throw error;
      api.updates.push(body);

      return { ...order, ...body };
    },
    isPending: false,
  }),
}));

vi.mock("@/hooks/api/product-groups", () => ({
  useProductGroups: () => ({ groups: [] }),
  useCreateProductGroup: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock("../components/product-group-combobox", () => ({
  ProductGroupCombobox: () => null,
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;

  return {
    useRouteModal: () => ({ handleSuccess: api.handleSuccess }),
    RouteFocusModal: Object.assign(Pass, {
      Form: ({
        form,
        children,
      }: {
        form: UseFormReturn;
        children: ReactNode;
      }) => <Form {...form}>{children}</Form>,
      Header: Pass,
      Title: Pass,
      Body: Pass,
      Footer: Pass,
      Close: Pass,
    }),
  };
});

import { OrderEdit } from "./order-edit";

const renderEdit = () =>
  render(
    <MemoryRouter initialEntries={["/ws/orders/o-1/edit"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/orders/:orderId/edit"
          element={<OrderEdit />}
        />
      </Routes>
    </MemoryRouter>,
  );

const save = () =>
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

describe("OrderEdit", () => {
  beforeEach(() => {
    api.updates = [];
    api.orderErrors = [];
    api.handleSuccess.mockReset();
    toast.error.mockReset();
  });

  it("keeps a total the shop typed and the order's code", async () => {
    renderEdit();
    save();

    await waitFor(() => expect(api.handleSuccess).toHaveBeenCalled());
    expect(api.updates).toEqual([
      expect.objectContaining({
        code: "DH-0007",
        total: 150000,
        items: [
          expect.objectContaining({
            name: "Serum C",
            quantity: 2,
            unitPrice: 100000,
          }),
        ],
        phone: "0901234567",
        address: "12 Lê Lợi, Huế",
        orderedAt: order.orderedAt,
      }),
    ]);
  });

  it("sends null to clear the phone and address", async () => {
    renderEdit();
    fireEvent.change(screen.getByLabelText(/^Phone/), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText(/^Delivery address/), {
      target: { value: "  " },
    });
    save();

    await waitFor(() => expect(api.handleSuccess).toHaveBeenCalled());
    expect(api.updates).toEqual([
      expect.objectContaining({ phone: null, address: null }),
    ]);
  });

  it("asks for a code instead of saving a blank one", async () => {
    renderEdit();
    fireEvent.change(screen.getByLabelText(/^Order code/), {
      target: { value: "" },
    });
    save();

    await waitFor(() =>
      expect(screen.getByText("Enter the order code")).toBeTruthy(),
    );
    expect(api.updates).toEqual([]);
  });

  it("marks the code when another order already has it", async () => {
    api.orderErrors = [{ response: { status: 409, data: {} } }];
    renderEdit();
    save();

    await waitFor(() =>
      expect(screen.getByText(/order code is taken/)).toBeTruthy(),
    );
    expect(api.handleSuccess).not.toHaveBeenCalled();
  });
});
