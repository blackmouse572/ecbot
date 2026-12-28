import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@repo/auth", () => ({ useAbility: () => ({ can: () => true }) }));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
const one = {
  id: "conv-1",
  createdAt: "2026-11-02T09:30:00.000Z",
  lastMessageAt: "2026-12-21T04:02:00.000Z",
};
const conversations = vi.hoisted((): { list: (typeof one)[] } => ({
  list: [],
}));

vi.mock("@/hooks/api/conversations", () => ({
  useConversations: () => ({ conversations: conversations.list }),
}));
vi.mock("@/hooks/api/orders", () => ({ useOrders: () => ({ orders: [] }) }));
vi.mock("@/hooks/api/customer-marketing", () => ({
  useCustomerMarketingEvents: () => ({ events: [] }),
}));
vi.mock("./activity-row", () => ({
  ActivityRow: ({ item, delay }: { item: { id: string }; delay: number }) => (
    <li data-delay={delay}>{item.id}</li>
  ),
}));

import { CustomerActivity } from "./customer-activity";

describe("CustomerActivity", () => {
  beforeEach(() => {
    conversations.list = [one];
  });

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

  it("fades lines in one after another, and only the new ones on Xem thêm", () => {
    conversations.list = Array.from({ length: 6 }, (_, i) => ({
      ...one,
      id: `conv-${i}`,
    }));

    render(
      <MemoryRouter>
        <CustomerActivity customerId="c1" />
      </MemoryRouter>,
    );

    const delays = () =>
      screen.getAllByRole("listitem").map((row) => row.dataset.delay);

    // 30 ms apart, the wait stops growing after the sixth line.
    expect(delays()).toEqual([
      "0",
      "30",
      "60",
      "90",
      "120",
      "150",
      "180",
      "180",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(delays().slice(8)).toEqual(["0", "30", "60", "90"]);
  });
});
