import "@/i18n";
import type { WorkspaceAnalytics } from "@/hooks/api/workspace-analytics";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TodayHeader } from "./today-header";

const state = {
  tiles: [] as { key: string; count: number }[],
  waiting: [] as Record<string, unknown>[],
};
const denied = new Set<string>();

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "w" }),
}));
vi.mock("../../hooks/use-attention-tiles", () => ({
  useAttentionTiles: () => state.tiles,
}));
vi.mock("@/hooks/api/conversations", () => ({
  useWaitingConversations: () => ({ data: state.waiting }),
}));
vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      !denied.has(`${action} ${subject}`),
  }),
}));

const day = (botResolved: number, handedOver: number, orders: number) => ({
  conversion: { daily: [{ day: "2026-12-23", newCustomers: 0, orders }] },
  bot: { daily: [{ day: "2026-12-23", botResolved, handedOver }] },
});

const renderHeader = (
  data: WorkspaceAnalytics = day(12, 3, 2) as unknown as WorkspaceAnalytics,
  tabs: ("conversion" | "bot")[] = ["conversion", "bot"],
) =>
  render(
    <MemoryRouter>
      <TodayHeader data={data} tabs={tabs} />
    </MemoryRouter>,
  );

describe("TodayHeader", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 23, 8, 15));
    state.tiles = [];
    state.waiting = [];
    denied.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("greets by the time of day under today's date", () => {
    renderHeader();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Good morning",
    );
    expect(screen.getByText("Wednesday 23 Dec")).toBeTruthy();
  });

  it("says good evening from 18:00", () => {
    vi.setSystemTime(new Date(2026, 11, 23, 18, 0));
    renderHeader();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Good evening",
    );
  });

  it("sums up the day: what the bot did and what is left for you", () => {
    state.tiles = [
      { key: "waiting", count: 6 },
      { key: "orders", count: 3 },
    ];
    renderHeader();
    expect(screen.getByTestId("today-summary").textContent).toBe(
      "Today the bot handled 12 chats on its own and logged 2 orders. 2 tasks are waiting for you.",
    );
  });

  it("says so when nothing waits", () => {
    renderHeader();
    expect(screen.getByTestId("today-summary").textContent).toContain(
      "Nothing is waiting for you.",
    );
  });

  it("leaves out the bot's work on a day it has done none", () => {
    renderHeader(day(0, 0, 0) as unknown as WorkspaceAnalytics);
    expect(screen.getByTestId("today-summary").textContent).toBe(
      "Nothing is waiting for you.",
    );
  });

  it("leaves out the bot's work for a member who cannot see it", () => {
    renderHeader(day(12, 3, 2) as unknown as WorkspaceAnalytics, []);
    expect(screen.getByTestId("today-summary").textContent).toBe(
      "Nothing is waiting for you.",
    );
  });

  it("puts the customer who has waited longest up front", () => {
    state.waiting = [
      {
        id: "c1",
        senderId: "1",
        senderName: "Võ Thanh Tâm",
        handoffReason: "Khách cần catalogue và hóa đơn VAT",
        lastMessageAt: new Date(2026, 11, 23, 7, 43).toISOString(),
      },
    ];
    renderHeader();
    expect(screen.getByText("Reply first")).toBeTruthy();
    expect(screen.getByText("Võ Thanh Tâm")).toBeTruthy();
    expect(screen.getByText("Waiting 32 min")).toBeTruthy();
    expect(screen.getByText("Khách cần catalogue và hóa đơn VAT")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Reply" }).getAttribute("href"),
    ).toBe("/w/conversations/c1");
  });

  it("has no reply card for a member who cannot open conversations", () => {
    denied.add("read CONVERSATION");
    state.waiting = [{ id: "c1", senderId: "1", senderName: "Tâm" }];
    renderHeader();
    expect(screen.queryByText("Reply first")).toBeNull();
  });
});
