import "@/i18n";
import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// jsdom has no Element.scroll; _DataTable calls it to reset scroll on page change.
Element.prototype.scroll = vi.fn();

const state = vi.hoisted(() => ({
  params: [] as { status?: string }[],
  ranges: [] as string[],
  rangePosts: [] as unknown[],
  retry: vi.fn(),
  oauth: [] as { platform: string; publish?: boolean }[],
  occasions: [] as unknown[],
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/accounts", () => ({
  useLinkAccount: () => ({ mutateAsync: vi.fn(), isPending: false }),
  usePreviewAccountLink: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useConfirmAccountLink: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/use-oauth-login", () => ({
  useOAuthLogin: (platform: string, options: { publish?: boolean }) => ({
    handleLinkClick: () => state.oauth.push({ platform, ...options }),
  }),
}));

const target = (over: Record<string, unknown>) => ({
  accountId: "a1",
  accountName: "Lumi Hà Nội",
  accountType: "FACEBOOK_PAGE",
  accountAvatar: null,
  status: "PUBLISHED",
  permalink: null,
  error: null,
  errorCode: null,
  publishedAt: null,
  ...over,
});

vi.mock("@/hooks/api/marketing-profile", () => ({
  useMarketingOccasions: () => ({
    occasions: state.occasions,
    isLoading: false,
    isError: false,
  }),
  useWriteOccasionPost: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/api/marketing-posts", () => ({
  useMarketingPostCounts: () => ({
    counts: {
      SUGGESTED: 3,
      DRAFT: 1,
      SCHEDULED: 2,
      PUBLISHING: 0,
      PUBLISHED: 19,
      FAILED: 1,
    },
  }),
  useRetryMarketingPost: () => ({ mutateAsync: state.retry, isPending: false }),
  useDeleteMarketingPost: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateMarketingPost: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRescheduleMarketingPost: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useMarketingPostRange: (_workspace: string, scheduledAt: string) => {
    state.ranges.push(scheduledAt);
    return { posts: state.rangePosts, isLoading: false, isError: false };
  },
  useMarketingPosts: (_workspace: string, params: { status?: string }) => {
    state.params.push(params);
    return {
      posts: [
        {
          id: "p1",
          text: "Hộp quà Tết 3 món, đặt trước giảm 15%\nChi tiết bên dưới",
          imageUrls: [],
          variants: {},
          status: "FAILED",
          source: "SUGGESTION",
          reason: null,
          scheduledAt: "2026-12-02T13:00:00.000Z",
          publishedAt: "2026-12-02T13:00:00.000Z",
          createdById: null,
          createdAt: "2026-12-01T09:00:00.000Z",
          targets: [
            target({
              accountId: "a1",
              status: "FAILED",
              errorCode: "NEEDS_PERMISSION",
            }),
            target({
              accountId: "a2",
              accountName: "Lumi Deals",
              accountType: "TELEGRAM_BOT",
              permalink: "https://t.me/lumideals/103",
            }),
          ],
        },
        {
          id: "p2",
          text: "Bộ dưỡng ẩm mùa đông",
          imageUrls: [],
          variants: {},
          status: "DRAFT",
          source: "MANUAL",
          reason: null,
          scheduledAt: null,
          publishedAt: null,
          createdById: "u1",
          createdBy: { id: "u1", name: "Ngọc Lan", email: "lan@lumi.vn" },
          createdAt: "2026-12-01T09:00:00.000Z",
          targets: [],
        },
      ],
      count: 2,
      isLoading: false,
      isError: false,
    };
  },
}));

import { MarketingPostList } from "./marketing-post-list";

const renderIt = (path = "/lumi/marketing/posts?view=list") =>
  render(
    <HelmetProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route
              path="/:workspaceSlug/marketing/posts"
              element={<MarketingPostList />}
            />
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </HelmetProvider>,
  );

describe("MarketingPostList", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    state.params = [];
    state.ranges = [];
    state.rangePosts = [];
    state.occasions = [];
    state.oauth = [];
    state.retry.mockReset().mockResolvedValue({});
  });

  it("lists every post but suggestions, with each tab's count", () => {
    renderIt();

    expect(state.params.at(-1)?.status).toBe(
      "DRAFT,SCHEDULED,PUBLISHING,PUBLISHED,FAILED",
    );
    // No Tất cả tab: with none picked, every post shows. Lịch is the open
    // part tab above them.
    expect(screen.queryByRole("tab", { name: /Tất cả/ })).toBeNull();
    expect(
      screen
        .getAllByRole("tab")
        .filter((tab) => tab.getAttribute("aria-selected") === "true")
        .map((tab) => tab.textContent),
    ).toEqual(["Lịch", "Danh sách"]);
    expect(screen.getByRole("tab", { name: /Lỗi\s*1/ })).toBeTruthy();
    expect(
      screen.getByText("Hộp quà Tết 3 món, đặt trước giảm 15%"),
    ).toBeTruthy();
    expect(screen.getByText("Bot gợi ý")).toBeTruthy();
    expect(screen.getByText("Ngọc Lan")).toBeTruthy();
    expect(screen.getByText("Chưa chọn")).toBeTruthy();
  });

  it("each tab lists its own statuses", () => {
    renderIt("/lumi/marketing/posts?view=list&tab=SCHEDULED");
    expect(state.params.at(-1)?.status).toBe("SCHEDULED,PUBLISHING");

    // Gợi ý lists suggestions as cards instead of the table.
    renderIt("/lumi/marketing/posts?view=list&tab=SUGGESTED");
    expect(state.params.at(-1)?.status).toBe("SUGGESTED");
    expect(
      screen.getAllByRole("button", { name: "Bỏ qua" }).length,
    ).toBeGreaterThan(0);

    // A key from Object's prototype is no tab: the list falls back to Tất cả.
    renderIt("/lumi/marketing/posts?view=list&tab=toString");
    expect(state.params.at(-1)?.status).toBe(
      "DRAFT,SCHEDULED,PUBLISHING,PUBLISHED,FAILED",
    );
  });

  it("tapping the open tab again shows every post", async () => {
    renderIt("/lumi/marketing/posts?view=list&tab=FAILED");
    expect(state.params.at(-1)?.status).toBe("FAILED");

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Lỗi/ }));

    await waitFor(() =>
      expect(state.params.at(-1)?.status).toBe(
        "DRAFT,SCHEDULED,PUBLISHING,PUBLISHED,FAILED",
      ),
    );
  });

  it("the calendar counts suggestions waiting and opens them", async () => {
    renderIt("/lumi/marketing/posts");

    fireEvent.click(screen.getByRole("link", { name: "3 gợi ý chờ duyệt" }));

    await waitFor(() => expect(state.params.at(-1)?.status).toBe("SUGGESTED"));
    expect(
      screen.getAllByRole("button", { name: "Bỏ qua" }).length,
    ).toBeGreaterThan(0);
  });

  it("opens each account's result: Bật đăng bài where posting is off, Xem bài where it went out, and Thử lại", async () => {
    renderIt();

    fireEvent.click(screen.getByText("Lỗi 1 trong 2 tài khoản"));

    expect(await screen.findByText("Đã đăng 1 trong 2 tài khoản")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem bài" })).toHaveProperty(
      "href",
      "https://t.me/lumideals/103",
    );

    fireEvent.click(screen.getByRole("button", { name: "Bật đăng bài" }));
    expect(state.oauth).toEqual([
      expect.objectContaining({ platform: "FACEBOOK_ACCOUNT", publish: true }),
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(state.retry).toHaveBeenCalledWith("p1"));
  });

  describe("calendar", () => {
    // Two days ahead at 10:00, so the slot is never in the past.
    const day = new Date();
    day.setDate(day.getDate() + 2);
    day.setHours(10, 0, 0, 0);
    const pad = (value: number) => String(value).padStart(2, "0");
    const dateParam = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

    const scheduled = (id: string, minutes: number, over = {}) => ({
      id,
      text: `Bài ${id}\nDòng thứ hai`,
      imageUrls: [],
      variants: {},
      status: "SCHEDULED",
      source: "MANUAL",
      reason: null,
      scheduledAt: new Date(day.getTime() + minutes * 60_000).toISOString(),
      publishedAt: null,
      createdById: null,
      createdAt: "2026-12-01T09:00:00.000Z",
      targets: [target({ status: "PENDING" })],
      ...over,
    });

    it("opens on Tuần: one card per hour, +N for the rest, logos capped", () => {
      const types = [
        "FACEBOOK_PAGE",
        "INSTAGRAM_PAGE",
        "TELEGRAM_BOT",
        "THREADS_ACCOUNT",
      ];
      state.rangePosts = [
        scheduled("p1", 0, {
          text: "Hộp quà Tết ".repeat(30),
          targets: [...types, "FACEBOOK_PAGE"].map((accountType, index) =>
            target({ accountId: `a${index}`, accountType, status: "PENDING" }),
          ),
        }),
        scheduled("p2", 15),
        scheduled("p3", 30),
        scheduled("p4", 45),
      ];
      renderIt(`/lumi/marketing/posts?date=${dateParam}`);

      expect(screen.getByRole("tab", { name: "Tuần" })).toHaveProperty(
        "ariaSelected",
        "true",
      );
      // The whole week is asked for, one day wider on each side.
      expect(JSON.parse(state.ranges.at(-1)!)).toHaveProperty("$gte");
      expect(screen.getAllByTestId("calendar-post")).toHaveLength(1);
      expect(screen.getByRole("button", { name: "+3" })).toBeTruthy();
      // 4 kinds of channel on 5 accounts: 3 logos, then +2.
      expect(screen.getByTitle("5 tài khoản").textContent).toBe("+2");
    });

    it("Xem nhanh shows the whole post and every account", async () => {
      state.rangePosts = [scheduled("p1", 0)];
      renderIt(`/lumi/marketing/posts?date=${dateParam}`);

      fireEvent.click(screen.getByRole("button", { name: "Bài p1" }));

      expect(await screen.findByText(/Dòng thứ hai/)).toBeTruthy();
      expect(screen.getByText("Lumi Hà Nội")).toBeTruthy();
      expect(screen.getByRole("link", { name: "Sửa" })).toBeTruthy();
    });

    it("Tháng shows three posts a day, then +N bài nữa", () => {
      state.rangePosts = ["p1", "p2", "p3", "p4", "p5"].map((id, index) =>
        scheduled(id, index * 60),
      );
      renderIt(`/lumi/marketing/posts?view=month&date=${dateParam}`);

      expect(screen.getAllByTestId("calendar-post")).toHaveLength(3);
      expect(screen.getByRole("button", { name: "+2 bài nữa" })).toBeTruthy();
    });

    it("Dịp sắp tới sits beside the calendar and labels its day", () => {
      state.occasions = [
        {
          date: dateParam,
          name: "Ngày ship",
          shop: true,
          posts: 0,
          suggested: 0,
        },
      ];
      renderIt(`/lumi/marketing/posts?view=month&date=${dateParam}`);

      expect(
        screen.getByRole("complementary", { name: "Dịp sắp tới" }),
      ).toBeTruthy();
      // Once on its calendar day, once in the rail.
      expect(screen.getAllByText("Ngày ship")).toHaveLength(2);
    });
  });
});
