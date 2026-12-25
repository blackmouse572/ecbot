import { TooltipProvider } from "@medusajs/ui";
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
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

vi.mock("@repo/auth", () => ({
  Can: ({ children }: { children: ReactNode }) => <>{children}</>,
  useAbility: () => ({ can: () => true }),
}));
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

const arrivalRow = (
  kind: string,
  key: string,
  label: string | null,
  newCustomers: number,
  purchased: number,
) => ({
  kind,
  key,
  label,
  detail: {},
  newCustomers,
  conversations: newCustomers + 1,
  purchased,
  lastAt: "2026-12-24T09:40:00.000Z",
  platforms: ["FACEBOOK_PAGE"],
  trend: [0, 1, 0, 2, 1, 0, 1],
});
const arrivalReport = {
  from: "2026-12-18T00:00:00.000Z",
  to: "2026-12-25T00:00:00.000Z",
  kinds: [
    { kind: "AD", newCustomers: 7, previousNewCustomers: 2 },
    { kind: "DIRECT", newCustomers: 3, previousNewCustomers: 3 },
    { kind: "STORY", newCustomers: 0, previousNewCustomers: 1 },
  ],
  rows: [
    arrivalRow("AD", "6045", "Hộp quà Tết 2027", 5, 2),
    arrivalRow("DIRECT", "page-1", null, 3, 1),
    arrivalRow("WEBSITE", "shop.vn/", "shop.vn/", 1, 0),
    arrivalRow("LINK", "tet", "tet", 1, 0),
    arrivalRow("POST", "1801", "Bánh Tết", 0, 1),
  ],
};
const useCustomerArrivalReport = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/api/customer-arrivals", () => ({ useCustomerArrivalReport }));
useCustomerArrivalReport.mockImplementation(() => ({
  report: arrivalReport,
  isLoading: false,
  isError: false,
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

  it("sums up who to message this week and what the sends brought", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { name: "49 khách nên nhắn tuần này" }),
    ).toBeTruthy();
    expect(screen.getByTestId("overview-summary")).toHaveTextContent(
      "Đã bỏ 6 khách không nên nhắn. Tin gửi 7 ngày qua: 6,1% khách trả lời, mang về 94 đơn.",
    );
  });

  it("puts the first thing to do next to the summary", () => {
    renderPage();

    const first = within(screen.getByTestId("do-first"));
    expect(first.getByText("1 khách nhắn tin lần đầu tuần này")).toBeTruthy();
    expect(
      first.getByRole("link", { name: "Chào khách mới" }).getAttribute("href"),
    ).toBe("/send/NEW");
    expect(
      screen.getByRole("link", { name: "Tạo chiến dịch" }).getAttribute("href"),
    ).toBe("/custom");
  });

  it("shows the stages as one bar, each with its count and change", () => {
    renderPage();

    const bar = within(screen.getByTestId("stage-bar"));
    expect(bar.getByText("18 khách, theo giai đoạn")).toBeTruthy();
    expect(bar.getByText("Mới biết")).toBeTruthy();
    expect(bar.getByText("12")).toBeTruthy();
    expect(bar.getByText("+2")).toBeTruthy();
  });

  it("gives each stage with customers to message a tile, and the rest one line", () => {
    renderPage();

    const price = within(screen.getByTestId("todo-ASKED_PRICE"));
    expect(price.getByText("48")).toBeTruthy();
    expect(
      price.getByText("khách hỏi giá 7 ngày qua nhưng chưa mua"),
    ).toBeTruthy();
    expect(price.getByText(/Đã bỏ 6 khách không nên nhắn/)).toBeTruthy();
    expect(screen.queryByTestId("todo-INTERESTED")).toBeNull();

    const rest = within(screen.getByTestId("not-needed"));
    expect(rest.getByText("Chưa cần nhắn")).toBeTruthy();
    expect(rest.getByText("Quan tâm")).toBeTruthy();
    expect(rest.getByText("3 khách")).toBeTruthy();
  });

  it("puts each stage's customers and their change on its tile, once", () => {
    renderPage();

    const fresh = within(screen.getByTestId("todo-NEW"));
    expect(fresh.getByText("12 khách")).toBeTruthy();
    expect(fresh.getByText("+2")).toBeTruthy();
    // Under 5 customers last time, a change says nothing.
    expect(
      within(screen.getByTestId("todo-ASKED_PRICE")).queryByText("+1"),
    ).toBeNull();
    expect(screen.queryByText(/tổng số khách/)).toBeNull();
  });

  it("names the funnel for what it counts", () => {
    renderPage();

    expect(screen.getByText("Khách đã đi qua mỗi giai đoạn")).toBeTruthy();
    expect(screen.getByText("Cộng dồn từ trước đến nay")).toBeTruthy();
  });

  it("compares a rate in points and a count by its difference", () => {
    renderPage();

    const results = within(screen.getByTestId("overview-results"));
    // The big number, then the range before and the range itself as bars.
    expect(results.getAllByText("1.963")).toHaveLength(2);
    expect(results.getByText("1.722")).toBeTruthy();
    expect(results.getByText("+241")).toBeTruthy();
    expect(results.getAllByText("6,1%").length).toBeGreaterThan(0);
    expect(results.getByText("-2,9 điểm")).toBeTruthy();
    expect(results.getByText("+9")).toBeTruthy();
    expect(results.getByText("2 khách đang tạm ngưng nhận tin")).toBeTruthy();
  });

  // Review on #919: Dừng nhận tin had no before/now bars.
  it("compares every result card with the range before, opt-outs too", () => {
    renderPage();

    const results = screen.getByTestId("overview-results");
    expect(results.querySelectorAll("dl")).toHaveLength(4);
  });

  it("opens the customer list filtered by the stage a tile, line or move is about", () => {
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

    const results = within(screen.getByTestId("overview-results"));
    expect(results.getAllByText("30 ngày trước").length).toBeGreaterThan(0);
    expect(results.getAllByText("30 ngày qua").length).toBeGreaterThan(0);
    expect(
      screen.getByText("Khách chuyển giai đoạn trong 30 ngày qua"),
    ).toBeTruthy();
  });

  it("keeps the Việc nên làm tiles in place while loading", () => {
    useMarketingOverview.mockReturnValueOnce({
      overview: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });
    renderPage();

    expect(screen.getAllByTestId("todo-skeleton")).toHaveLength(3);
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

  it("says in one line when the bot has not nudged anyone yet", () => {
    useMarketingOverview.mockReturnValueOnce({
      overview: {
        ...overview,
        nudges: {
          sent: 0,
          sentPrevious: 0,
          replied: 0,
          repliedPrevious: 0,
          orders: 0,
          ordersPrevious: 0,
          notNeeded: 0,
          notNeededPrevious: 0,
        },
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    renderPage();

    expect(screen.queryByTestId("overview-nudges")).toBeNull();
    expect(screen.getByTestId("nudges-line")).toHaveTextContent(
      "Bot tự nhắc khách hỏi giá: chưa nhắc khách nào trong 7 ngày qua.",
    );
  });

  it("hides the nudges when no agent has them on", () => {
    renderPage();

    expect(screen.queryByTestId("overview-nudges")).toBeNull();
    expect(screen.queryByTestId("nudges-line")).toBeNull();
  });

  it("shows new customers by kind and the three sources that brought most", () => {
    renderPage();
    const card = screen.getByTestId("overview-arrivals");

    expect(useCustomerArrivalReport).toHaveBeenCalledWith("7d");
    expect(card).toHaveTextContent("10khách mới");
    // Kinds with no new customer in the range stay out.
    expect(within(card).queryByText("Story")).toBeNull();
    const top = within(card).getAllByRole("link", { name: /đã mua/ });
    expect(top).toHaveLength(3);
    expect(top[0]).toHaveTextContent("Hộp quà Tết 2027");
    expect(top[0]).toHaveAttribute(
      "href",
      "/lumi/customers?arrivalSource=AD%3A6045",
    );
    expect(
      within(card).getByRole("link", { name: "Xem tất cả" }),
    ).toHaveAttribute("href", "/arrivals");
  });

  it("says where customers will show when none came in the range", () => {
    useCustomerArrivalReport.mockReturnValueOnce({
      report: { ...arrivalReport, kinds: [], rows: [] },
      isLoading: false,
      isError: false,
    });
    renderPage();

    expect(screen.getByTestId("overview-arrivals")).toHaveTextContent(
      "Khi khách nhắn tới từ quảng cáo",
    );
  });
});
