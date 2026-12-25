import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@medusajs/ui";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { format } from "date-fns";
import type { ReactNode } from "react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import "@/i18n";
import i18n from "@/i18n";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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
    replied: 120,
    repliedPrevious: 155,
    posts: 4,
    postsPrevious: 1,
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

const posts = vi.hoisted(() => ({
  counts: { SUGGESTED: 2, SCHEDULED: 1 } as Record<string, number>,
  occasions: [] as unknown[],
  write: vi.fn(),
}));
vi.mock("@/hooks/api/marketing-posts", () => ({
  useMarketingPostCounts: () => ({ counts: posts.counts, isLoading: false }),
}));
vi.mock("@/hooks/api/marketing-profile", () => ({
  useMarketingOccasions: () => ({
    occasions: posts.occasions,
    isLoading: false,
  }),
  useWriteOccasionPost: () => ({ mutateAsync: posts.write, isPending: false }),
}));

/** yyyy-MM-dd, `days` from today. */
const inDays = (days: number) => {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return format(day, "yyyy-MM-dd");
};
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

  beforeEach(() => {
    posts.counts = { SUGGESTED: 2, SCHEDULED: 1 };
    posts.occasions = [];
    posts.write.mockReset().mockResolvedValue({});
  });

  it("says how many jobs this week and what the sends brought", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { name: "Tuần này làm 3 việc là đủ" }),
    ).toBeTruthy();
    expect(screen.getByTestId("overview-summary")).toHaveTextContent(
      "Tin gửi 7 ngày qua có 120 lượt trả lời và mang về 94 đơn.",
    );
  });

  it("lists at most three jobs, the first send, the Gợi ý waiting, then the next send", () => {
    renderPage();

    const jobs = screen.getAllByTestId("overview-job");
    expect(jobs).toHaveLength(3);
    const [send, review, next] = jobs.map((job) => within(job));
    expect(send.getByText("1 khách nhắn tin lần đầu tuần này")).toBeTruthy();
    expect(
      send.getByRole("link", { name: "Chào khách mới" }).getAttribute("href"),
    ).toBe("/send/NEW");
    expect(review.getByText("Duyệt 2 bài AI viết sẵn")).toBeTruthy();
    expect(
      review.getByRole("link", { name: "Xem 2 bài" }).getAttribute("href"),
    ).toBe("/posts?view=list&tab=SUGGESTED");
    expect(
      next.getByRole("link", { name: "Nhắc kèm ưu đãi" }).getAttribute("href"),
    ).toBe("/send/ASKED_PRICE");
    expect(screen.getByText("1 bài đã hẹn giờ đăng")).toBeTruthy();
  });

  it("asks the AI for a post when a date close by has none", async () => {
    posts.occasions = [
      { date: inDays(30), name: "Xa quá", shop: false, posts: 0, suggested: 0 },
      {
        date: inDays(5),
        name: "Tết Dương lịch",
        shop: false,
        posts: 0,
        suggested: 0,
      },
    ];
    posts.counts = { SUGGESTED: 0, SCHEDULED: 0 };
    renderPage();

    const job = within(screen.getAllByTestId("overview-job")[1]);
    expect(job.getByText(/Chưa có bài cho Tết Dương lịch/)).toBeTruthy();
    fireEvent.click(job.getByRole("button", { name: "Nhờ AI viết bài" }));

    await waitFor(() =>
      expect(posts.write).toHaveBeenCalledWith({
        name: "Tết Dương lịch",
        date: inDays(5),
      }),
    );
  });

  it("says the week is done when there is nothing to do", () => {
    useMarketingOverview.mockReturnValueOnce({
      overview: {
        ...overview,
        todos: overview.todos.map((todo) => ({ ...todo, count: 0 })),
      },
      isLoading: false,
      isError: false,
      error: null,
    });
    posts.counts = { SUGGESTED: 0, SCHEDULED: 0 };
    renderPage();

    expect(
      screen.getByRole("heading", { name: "Tuần này xong rồi" }),
    ).toBeTruthy();
    expect(screen.queryByTestId("overview-job")).toBeNull();
  });

  it("keeps Tạo chiến dịch and Cài đặt gửi tin out of sight, in ⋯", async () => {
    renderPage();

    expect(screen.queryByRole("link", { name: "Tạo chiến dịch" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Cài đặt gửi tin" })).toBeNull();

    const more = screen
      .getAllByRole("button")
      .find((b) => b.getAttribute("aria-haspopup") === "menu");
    await userEvent.setup().click(more!);

    expect(
      (
        await screen.findByRole("menuitem", { name: "Tạo chiến dịch" })
      ).getAttribute("href"),
    ).toBe("/custom");
    expect(
      screen
        .getByRole("menuitem", { name: "Cài đặt gửi tin" })
        .getAttribute("href"),
    ).toBe("/settings");
  });

  it("lists the customers by stage, each row opening them, with its change", () => {
    renderPage();

    expect(screen.getByTestId("stage-bar")).toBeTruthy();
    const fresh = within(screen.getByRole("link", { name: /Mới biết/ }));
    expect(fresh.getByText("12")).toBeTruthy();
    expect(fresh.getByText("+2")).toBeTruthy();
    // Under 5 customers last time, a change says nothing.
    expect(
      within(screen.getByRole("link", { name: /Hỏi giá/ })).queryByText("+1"),
    ).toBeNull();
  });

  it("names the funnel for what it counts", () => {
    renderPage();

    expect(screen.getByText("Khách đã đi qua mỗi giai đoạn")).toBeTruthy();
    expect(screen.getByText("Cộng dồn từ trước đến nay")).toBeTruthy();
  });

  it("counts what marketing did against the range before", () => {
    renderPage();

    const results = within(screen.getByTestId("overview-results"));
    // The big number, then the range before and the range itself as bars.
    expect(results.getAllByText("1.963")).toHaveLength(2);
    expect(results.getByText("1.722")).toBeTruthy();
    expect(results.getByText("+241")).toBeTruthy();
    expect(results.getByText("Lượt trả lời")).toBeTruthy();
    expect(results.getByText("-35")).toBeTruthy();
    expect(results.getByText("Bài đã đăng")).toBeTruthy();
    expect(
      screen.getByTestId("overview-results").querySelectorAll("dl"),
    ).toHaveLength(4);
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

    const results = within(screen.getByTestId("overview-results"));
    expect(results.getAllByText("30 ngày trước").length).toBeGreaterThan(0);
    expect(results.getAllByText("30 ngày qua").length).toBeGreaterThan(0);
    expect(
      screen.getByText("Khách chuyển giai đoạn trong 30 ngày qua"),
    ).toBeTruthy();
  });

  it("holds the place of the jobs while loading", () => {
    useMarketingOverview.mockReturnValueOnce({
      overview: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });
    renderPage();

    expect(screen.queryByTestId("overview-job")).toBeNull();
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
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
