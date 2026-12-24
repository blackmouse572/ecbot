import "@/i18n";
import type { WorkspaceAnalytics } from "@/hooks/api/workspace-analytics";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TodayHeader } from "./today-header";

const state = {
  tiles: [] as { key: string; count: number }[],
  waiting: [] as Record<string, unknown>[],
  countsLoading: false,
};
const denied = new Set<string>();

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "w" }),
}));
vi.mock("../../hooks/use-attention-tiles", () => ({
  useAttentionTiles: () => ({
    tiles: state.tiles,
    isLoading: state.countsLoading,
  }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  useWaitingConversations: () => ({ data: state.waiting }),
}));
vi.mock("@/components/common/customer-avatar", () => ({
  CustomerAvatar: (p: { photo?: string | null; seed?: string | null }) => (
    <span
      data-testid="customer-avatar"
      data-photo={p.photo ?? ""}
      data-seed={p.seed ?? ""}
    />
  ),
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
  isLoading = false,
) =>
  render(
    <MemoryRouter>
      <TodayHeader data={data} tabs={tabs} isLoading={isLoading} />
    </MemoryRouter>,
  );

describe("TodayHeader", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 23, 8, 15));
    state.tiles = [];
    state.waiting = [];
    state.countsLoading = false;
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

  it("waits for the numbers before saying nothing waits", () => {
    state.countsLoading = true;
    renderHeader();
    expect(screen.queryByText(/Nothing is waiting/)).toBeNull();
    expect(screen.getByTestId("today-summary-loading")).toBeTruthy();
  });

  it("waits for today's analytics too", () => {
    renderHeader(undefined, undefined, true);
    expect(screen.queryByTestId("today-summary")).toBeNull();
  });

  it("groups the thousands of a busy day", () => {
    renderHeader(day(12480, 3, 1200) as unknown as WorkspaceAnalytics);
    expect(screen.getByTestId("today-summary").textContent).toContain(
      "handled 12,480 chats on its own and logged 1,200 orders",
    );
  });

  it("dithers the greeting on a phone too, in the corner above the summary", () => {
    const { container } = renderHeader();
    const dithers = [...container.querySelectorAll("div[aria-hidden]")];
    expect(dithers.map((d) => d.getAttribute("class"))).toEqual([
      expect.stringContaining("max-md:hidden"),
      expect.stringContaining("md:hidden"),
    ]);
    // The design's sizes (Doop 01a, 01b): small enough on a phone to fade
    // out before the greeting and the summary.
    const size = (d: Element) =>
      ["rx", "ry"].map((a) => d.querySelector("ellipse")?.getAttribute(a));
    expect(size(dithers[0])).toEqual(["500", "180"]);
    expect(size(dithers[1])).toEqual(["190", "65"]);
  });

  it("tells a member who sees the bot but not orders what the bot did", () => {
    renderHeader(day(12, 3, 2) as unknown as WorkspaceAnalytics, ["bot"]);
    expect(screen.getByTestId("today-summary").textContent).toBe(
      "Today the bot handled 12 chats on its own. Nothing is waiting for you.",
    );
  });

  it("leaves out the bot's work for a member who cannot see it", () => {
    renderHeader(day(12, 3, 2) as unknown as WorkspaceAnalytics, []);
    expect(screen.getByTestId("today-summary").textContent).toBe(
      "Nothing is waiting for you.",
    );
  });

  it("shows the first customer's face, the same one as in the inbox", () => {
    state.waiting = [
      {
        id: "c1",
        senderId: "1",
        customerId: "cust-1",
        senderName: "Võ Thanh Tâm",
        lastMessageAt: new Date(2026, 11, 23, 7, 43).toISOString(),
      },
    ];
    renderHeader();
    expect(screen.getByTestId("customer-avatar").dataset.seed).toBe("cust-1");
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
