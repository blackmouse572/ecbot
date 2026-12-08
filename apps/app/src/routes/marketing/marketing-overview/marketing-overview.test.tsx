import { TooltipProvider } from "@medusajs/ui";
import { render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import i18n from "@/i18n";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
type G = typeof globalThis & { ResizeObserver: typeof ResizeObserverMock };
(globalThis as G).ResizeObserver =
  (globalThis as G).ResizeObserver ?? ResizeObserverMock;

const stage = (s: string, current: number, previous: number) => ({
  stage: s,
  current,
  previous,
});
const overview = {
  total: 10,
  days: 30,
  since: "2026-11-13T00:00:00.000Z",
  stages: [
    stage("NEW", 12, 10),
    stage("INTERESTED", 2, 2),
    stage("ASKED_PRICE", 2, 1),
    stage("BOUGHT_ONCE", 1, 1),
    stage("BOUGHT_REPEAT", 1, 0),
  ],
  dormant: 3,
  funnel: [],
  moves: [{ from: "ASKED_PRICE", to: "BOUGHT_ONCE", count: 2 }],
  todos: [
    { key: "NEW", count: 1, excluded: 0 },
    { key: "INTERESTED", count: 0, excluded: 0 },
    { key: "ASKED_PRICE", count: 48, excluded: 6 },
    { key: "CROSS_SELL", count: 0, excluded: 0 },
    { key: "REPURCHASE", count: 0, excluded: 0 },
    { key: "WIN_BACK", count: 0, excluded: 0 },
  ],
  todoTotal: { count: 49, excluded: 6 },
  health: {
    optOuts: 1,
    optOutsPrevious: 0,
    paused: 2,
    sent: 1963,
    sentPrevious: 1722,
    replyRate: 6.1,
    replyRatePrevious: 9,
    orders: 94,
    ordersPrevious: 85,
  },
} as unknown as MarketingOverviewResponseDto;

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
const useMarketingOverview = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/api/marketing-overview", () => ({ useMarketingOverview }));
useMarketingOverview.mockImplementation(() => ({
  overview,
  isLoading: false,
  isError: false,
  error: null,
}));

import { MarketingOverview } from "./marketing-overview";

const renderPage = (url = "/") =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <TooltipProvider>
          <MarketingOverview />
        </TooltipProvider>
      </MemoryRouter>
    </HelmetProvider>,
  );

describe("MarketingOverview", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("shows each Việc nên làm row with its count and who was left out", () => {
    renderPage();

    const price = within(screen.getByTestId("todo-ASKED_PRICE"));
    expect(
      price.getByText("48 khách hỏi giá 7 ngày qua nhưng chưa mua"),
    ).toBeTruthy();
    expect(price.getByText(/Đã bỏ 6 khách không nên nhắn/)).toBeTruthy();
    expect(
      within(screen.getByTestId("todo-INTERESTED")).getByText(
        "Chưa có khách nào cần nhắn ở giai đoạn này.",
      ),
    ).toBeTruthy();
  });

  it("puts each stage's customers and their change on its row, once", () => {
    renderPage();

    const fresh = within(screen.getByTestId("todo-NEW"));
    expect(fresh.getByText("12 khách")).toBeTruthy();
    expect(fresh.getByText("+2")).toBeTruthy();
    // Under 5 customers last time, a change says nothing.
    expect(
      within(screen.getByTestId("todo-ASKED_PRICE")).queryByText("+1"),
    ).toBeNull();
    expect(
      within(screen.getByTestId("todo-WIN_BACK")).getByText("3 khách"),
    ).toBeTruthy();
    expect(screen.queryByText(/tổng số khách/)).toBeNull();
  });

  it("names the funnel for what it counts", () => {
    renderPage();

    expect(screen.getByText("Khách đã đi qua mỗi giai đoạn")).toBeTruthy();
    expect(screen.getByText("Cộng dồn từ trước đến nay")).toBeTruthy();
  });

  it("compares a rate in points and a count by its difference", () => {
    renderPage();

    expect(screen.getByText("1.963")).toBeTruthy();
    expect(screen.getByText("+241")).toBeTruthy();
    expect(screen.getByText("6,1%")).toBeTruthy();
    expect(screen.getByText("-2,9 điểm")).toBeTruthy();
    expect(screen.getByText("+9")).toBeTruthy();
  });

  it("opens the customer list filtered by the stage a row or move is about", () => {
    renderPage();

    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toContain("/lumi/customers?stage=ASKED_PRICE");
    expect(hrefs).toContain("/lumi/customers?dormant=true");
    expect(
      screen.getByRole("link", { name: "Xem khách" }).getAttribute("href"),
    ).toBe("/lumi/customers?stage=BOUGHT_ONCE");
  });

  it("loads the range from the link, last 7 days by default", () => {
    renderPage();
    expect(useMarketingOverview).toHaveBeenLastCalledWith("lumi", "7d");

    renderPage("/?range=30d");
    expect(useMarketingOverview).toHaveBeenLastCalledWith("lumi", "30d");
  });

  it("words the comparisons by the range the numbers cover", () => {
    renderPage("/?range=30d");

    expect(
      screen.getAllByText("30 ngày qua, so với 30 ngày trước").length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText("Khách chuyển giai đoạn trong 30 ngày qua"),
    ).toBeTruthy();
  });

  it("keeps all six Việc nên làm rows in place while loading", () => {
    useMarketingOverview.mockReturnValueOnce({
      overview: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });
    renderPage();

    expect(screen.getAllByTestId("todo-skeleton")).toHaveLength(6);
  });

  it("shows the bot's nudges to customers who asked the price", () => {
    useMarketingOverview.mockReturnValueOnce({
      overview: {
        ...overview,
        nudges: {
          sent: 40,
          sentPrevious: 30,
          replied: 14,
          repliedPrevious: 9,
          orders: 5,
          ordersPrevious: 2,
          notNeeded: 11,
          notNeededPrevious: 8,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    renderPage();

    const nudges = within(screen.getByTestId("overview-nudges"));
    expect(nudges.getByText("Bot tự nhắc khách hỏi giá")).toBeTruthy();
    expect(nudges.getByText("Đã nhắc")).toBeTruthy();
    expect(nudges.getByText("40")).toBeTruthy();
    expect(nudges.getByText("Khách trả lời trong 24 giờ")).toBeTruthy();
    expect(nudges.getByText("Đơn hoặc lịch hẹn sau khi nhắc")).toBeTruthy();
    expect(nudges.getByText("Không cần nhắc nữa")).toBeTruthy();
  });

  it("hides the nudges when no agent has them on", () => {
    renderPage();

    expect(screen.queryByTestId("overview-nudges")).toBeNull();
  });
});
