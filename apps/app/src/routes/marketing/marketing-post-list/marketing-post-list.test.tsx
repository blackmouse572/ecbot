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
  retry: vi.fn(),
  oauth: [] as { platform: string; publish?: boolean }[],
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/accounts", () => ({
  useLinkAccount: () => ({ mutateAsync: vi.fn(), isPending: false }),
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

const renderIt = (path = "/lumi/marketing/posts") =>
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
    state.oauth = [];
    state.retry.mockReset().mockResolvedValue({});
  });

  it("lists every post but suggestions, with each tab's count", () => {
    renderIt();

    expect(state.params.at(-1)?.status).toBe(
      "DRAFT,SCHEDULED,PUBLISHING,PUBLISHED,FAILED",
    );
    expect(screen.getByRole("tab", { name: /Tất cả\s*23/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Lỗi\s*1/ })).toBeTruthy();
    expect(
      screen.getByText("Hộp quà Tết 3 món, đặt trước giảm 15%"),
    ).toBeTruthy();
    expect(screen.getByText("Bot gợi ý")).toBeTruthy();
    expect(screen.getByText("Ngọc Lan")).toBeTruthy();
    expect(screen.getByText("Chưa chọn")).toBeTruthy();
  });

  it("each tab lists its own statuses", () => {
    renderIt("/lumi/marketing/posts?tab=SCHEDULED");
    expect(state.params.at(-1)?.status).toBe("SCHEDULED,PUBLISHING");

    // Gợi ý lists suggestions as cards, with Duyệt, instead of the table.
    renderIt("/lumi/marketing/posts?tab=SUGGESTED");
    expect(state.params.at(-1)?.status).toBe("SUGGESTED");
    expect(
      screen.getAllByRole("button", { name: "Duyệt và lên lịch" }).length,
    ).toBeGreaterThan(0);

    // A key from Object's prototype is no tab: the list falls back to Tất cả.
    renderIt("/lumi/marketing/posts?tab=toString");
    expect(state.params.at(-1)?.status).toBe(
      "DRAFT,SCHEDULED,PUBLISHING,PUBLISHED,FAILED",
    );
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
});
