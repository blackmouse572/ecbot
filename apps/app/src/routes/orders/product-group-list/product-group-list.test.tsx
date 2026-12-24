import type { ProductGroupGetResponseDto } from "@/hooks/api/product-groups";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ phone: false }));

vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => state.phone,
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/use-undoable-delete", () => ({
  useUndoableDelete: () => ({
    visible: <T,>(rows: T[]) => rows,
    remove: vi.fn(),
  }),
}));
vi.mock("@/hooks/api/product-groups", () => ({
  useProductGroups: () => ({
    groups: [
      {
        id: "g1",
        name: "Cà phê hạt",
        repurchaseDays: 30,
        learnedRepurchaseDays: 30,
        repurchasePairs: 8,
        confirmedOrders: 48,
        customers: 21,
      },
      { id: "g2", name: "Bánh kem", confirmedOrders: 12, customers: 11 },
    ] as ProductGroupGetResponseDto[],
    count: 2,
    isLoading: false,
    isError: false,
  }),
  useDeleteProductGroup: () => ({ mutateAsync: vi.fn() }),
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
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key} ${JSON.stringify(options)}` : key,
    i18n: { language: "vi" },
  }),
}));

import { ProductGroupList } from "./product-group-list";

const renderList = () =>
  render(
    <HelmetProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={["/lumi/product-groups"]}>
          <ProductGroupList />
        </MemoryRouter>
      </TooltipProvider>
    </HelmetProvider>,
  );

describe("ProductGroupList", () => {
  beforeAll(() => {
    Element.prototype.scroll = vi.fn();
  });

  it("drops the long note under the table", () => {
    state.phone = false;
    renderList();

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("orders.groups.howLearned")).toBeNull();
    expect(
      screen.getByRole("link", { name: /orders.import.open/ }),
    ).toBeInTheDocument();
  });

  it("shows each group as a card on a phone, import in ⋯", () => {
    state.phone = true;
    renderList();

    expect(screen.queryByRole("table")).toBeNull();
    expect(
      screen.getByText(
        'orders.groups.card.counts {"orders":"48","customers":"21"}',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("orders.groups.noCycle")).toBeInTheDocument();
    // Tạo nhóm hàng stays a button; the import moves into the header ⋯.
    expect(
      screen.getByRole("link", { name: /orders.groups.create/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /orders.import.open/ }),
    ).toBeNull();
    const menus = screen.getAllByRole("menu");
    expect(
      menus.some((menu) => within(menu).queryByText("orders.import.open")),
    ).toBe(true);
  });
});
