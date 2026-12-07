import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const marketing = vi.hoisted(() => ({
  value: {
    permission: "GRANTED",
    hostile: true,
    freeWindows: [],
    permissionEvent: null,
  } as Record<string, unknown>,
}));

vi.mock("@repo/auth", () => ({ useAbility: () => ({ can: () => false }) }));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "acme" }),
}));
vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({ flags: { orders: false } }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useCustomerOrderSummary: () => ({ summary: undefined }),
  useOrders: () => ({ orders: [] }),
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
});
