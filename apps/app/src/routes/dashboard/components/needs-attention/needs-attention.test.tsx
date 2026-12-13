import "@/i18n";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NeedsAttention } from "./needs-attention";

const counts = { waiting: 0, recentPriceAsks: 0, knowledgeGaps: 0 };
const denied = new Set<string>();

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "w" }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  usePausedConversationsCount: () => counts.waiting,
}));
vi.mock("@/hooks/api/nav-counts", () => ({
  useNavCounts: () => ({
    pendingSuggestions: 0,
    accountsNeedingAttention: 0,
    toolsNeedingAttention: 0,
    recentPriceAsks: counts.recentPriceAsks,
    knowledgeGaps: counts.knowledgeGaps,
  }),
}));
vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      !denied.has(`${action} ${subject}`),
  }),
}));

const renderSection = () =>
  render(
    <MemoryRouter>
      <NeedsAttention />
    </MemoryRouter>,
  );

describe("NeedsAttention (Cần bạn xử lý)", () => {
  beforeEach(() => {
    Object.assign(counts, { waiting: 0, recentPriceAsks: 0, knowledgeGaps: 0 });
    denied.clear();
  });

  it("is hidden when nothing needs the owner", () => {
    const { container } = renderSection();
    expect(container.innerHTML).toBe("");
  });

  it("shows one tile per kind of work, each with its count and link", () => {
    Object.assign(counts, { waiting: 3, recentPriceAsks: 4, knowledgeGaps: 2 });
    renderSection();

    expect(screen.getByText("3 tasks")).toBeTruthy();
    expect(
      screen.getByText("3 customers are waiting for your reply"),
    ).toBeTruthy();
    expect(
      screen.getByText("In the last 24h, 4 customers asked for a price"),
    ).toBeTruthy();
    expect(
      screen.getByText("2 questions the bot could not answer"),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Reply to customers" })
        .getAttribute("href"),
    ).toBe("/w/conversations?conv_waiting=1");
    expect(
      screen.getByRole("link", { name: "View customers" }).getAttribute("href"),
    ).toBe("/w/customers?stage=ASKED_PRICE");
    expect(
      screen.getByRole("link", { name: "Add knowledge" }).getAttribute("href"),
    ).toBe("/w/dashboard/knowledge-gaps");
  });

  it("leaves out tiles with no work", () => {
    counts.knowledgeGaps = 1;
    renderSection();

    expect(screen.getByText("1 task")).toBeTruthy();
    expect(screen.queryByText("Customers waiting for you")).toBeNull();
    expect(screen.queryByText("Asked for a price, not closed")).toBeNull();
    expect(
      screen.getByText("1 question the bot could not answer"),
    ).toBeTruthy();
  });

  it("leaves out work the member cannot do", () => {
    Object.assign(counts, { waiting: 3, recentPriceAsks: 4, knowledgeGaps: 2 });
    denied.add("update KNOWLEDGE_BASE");
    denied.add("read CUSTOMER");
    renderSection();

    expect(screen.getByText("1 task")).toBeTruthy();
    expect(screen.queryByText("Missing knowledge")).toBeNull();
    expect(screen.queryByText("Asked for a price, not closed")).toBeNull();
  });
});
