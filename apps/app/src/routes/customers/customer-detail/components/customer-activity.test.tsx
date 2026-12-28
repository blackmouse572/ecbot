import "@/i18n";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@repo/auth", () => ({ useAbility: () => ({ can: () => true }) }));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  useConversations: () => ({
    conversations: [
      {
        id: "conv-1",
        createdAt: "2026-11-02T09:30:00.000Z",
        lastMessageAt: "2026-12-21T04:02:00.000Z",
      },
    ],
  }),
}));
vi.mock("@/hooks/api/orders", () => ({ useOrders: () => ({ orders: [] }) }));
vi.mock("@/hooks/api/customer-marketing", () => ({
  useCustomerMarketingEvents: () => ({ events: [] }),
}));
vi.mock("./activity-row", () => ({
  ActivityRow: ({ item }: { item: { id: string } }) => <span>{item.id}</span>,
}));

import { CustomerActivity } from "./customer-activity";

describe("CustomerActivity", () => {
  // The page's tabs already split messages, purchases and marketing.
  it("lists everything with a count, and no filter buttons", () => {
    render(
      <MemoryRouter>
        <CustomerActivity customerId="c1" />
      </MemoryRouter>,
    );

    expect(screen.getByText("2 events")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "All" })).toBeNull();
  });
});
