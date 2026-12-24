import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const orders = vi.hoisted(() => ({
  canRead: false,
  summary: undefined as Record<string, number | string> | undefined,
}));

const marketing = vi.hoisted(() => ({
  value: {
    permission: "GRANTED",
    hostile: true,
    freeWindows: [],
    permissionEvent: null,
  } as Record<string, unknown>,
}));

vi.mock("@repo/auth", () => ({
  useAbility: () => ({ can: () => orders.canRead }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "acme" }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useCustomerOrderSummary: () => ({ summary: orders.summary }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  useConversations: () => ({ conversations: [] }),
}));
vi.mock("@/hooks/api/customer-marketing", () => ({
  useCustomerMarketing: () => ({ marketing: marketing.value }),
}));

import { CustomerStats } from "./customer-stats";

describe("CustomerStats", () => {
  // The panel said "Khó chịu" while this tile said "Đồng ý" (P0).
  it("shows an upset customer as upset, like the side panel", () => {
    render(<CustomerStats customerId="c1" />);

    expect(screen.getByText("Upset, stopped")).toBeInTheDocument();
  });

  it("shows the permission for everyone else", () => {
    marketing.value = {
      ...marketing.value,
      permission: "GRANTED",
      hostile: false,
    };
    render(<CustomerStats customerId="c1" />);

    expect(screen.getByText("Agreed")).toBeInTheDocument();
  });

  it("sums what they bought in one tile: the total, how many and when last", () => {
    orders.canRead = true;
    // Count, total and date come from one summary, so they always agree.
    orders.summary = {
      totalSpent: 1200000,
      confirmedOrders: 1,
      lastOrderedAt: "2026-12-02T05:00:00.000Z",
    };
    render(<CustomerStats customerId="c1" />);

    expect(screen.getByText("Purchases")).toBeInTheDocument();
    expect(screen.getByText(/1,200,000/)).toBeInTheDocument();
    expect(screen.getByText("1 order, latest 02/12")).toBeInTheDocument();
    expect(screen.queryByText("Spent")).not.toBeInTheDocument();
    expect(screen.queryByText("Last order")).not.toBeInTheDocument();
  });

  it("says plainly when they have not bought yet", () => {
    orders.canRead = true;
    orders.summary = { totalSpent: 0, confirmedOrders: 0 };
    render(<CustomerStats customerId="c1" />);

    expect(screen.getByText("Not bought yet")).toBeInTheDocument();
    expect(screen.queryByText(/₫|VND/)).not.toBeInTheDocument();
  });

  // Review on #918: a summary on its way (or failed) is not "no purchases".
  it("shows a dash, not Not bought yet, until the summary is in", () => {
    orders.canRead = true;
    orders.summary = undefined;
    render(<CustomerStats customerId="c1" />);

    expect(screen.queryByText("Not bought yet")).not.toBeInTheDocument();
    expect(screen.getAllByText("–").length).toBeGreaterThan(0);
  });
});
