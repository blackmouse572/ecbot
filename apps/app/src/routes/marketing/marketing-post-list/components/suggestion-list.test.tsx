import "@/i18n";
import i18n from "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ update: vi.fn(), remove: vi.fn() }));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/marketing-posts", () => ({
  useUpdateMarketingPost: () => ({
    mutateAsync: state.update,
    isPending: false,
  }),
  useDeleteMarketingPost: () => ({
    mutateAsync: state.remove,
    isPending: false,
  }),
}));

import { SuggestionList } from "./suggestion-list";

const suggestion = {
  id: "s1",
  text: "Còn 6 ngày tới 12/12, đặt trước hộp quà giảm 15%",
  imageUrls: [],
  variants: {},
  status: "SUGGESTED",
  source: "SUGGESTION",
  reason: "12/12 sắp tới",
  scheduledAt: "2030-12-09T13:00:00.000Z",
  publishedAt: null,
  createdAt: "2030-12-07T00:00:00.000Z",
  targets: [
    {
      accountId: "fb",
      accountName: "Lumi Hà Nội",
      accountType: "FACEBOOK_PAGE",
      status: "PENDING",
    },
    {
      accountId: "tg",
      accountName: "Lumi Deals",
      accountType: "TELEGRAM_BOT",
      status: "PENDING",
    },
  ],
} as never;

const renderIt = (posts = [suggestion]) =>
  render(
    <MemoryRouter>
      <SuggestionList posts={posts} isLoading={false} />
    </MemoryRouter>,
  );

describe("SuggestionList", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    state.update.mockReset().mockResolvedValue({});
    state.remove.mockReset().mockResolvedValue({});
  });

  it("shows why the bot wrote it, and Duyệt schedules it at its time", async () => {
    renderIt();

    expect(screen.getByText("12/12 sắp tới")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sửa" })).toHaveProperty(
      "href",
      expect.stringContaining("/s1/edit"),
    );
    fireEvent.click(screen.getByRole("button", { name: "Duyệt và lên lịch" }));

    await waitFor(() =>
      expect(state.update).toHaveBeenCalledWith({
        post: "s1",
        body: {
          text: "Còn 6 ngày tới 12/12, đặt trước hộp quà giảm 15%",
          imageUrls: [],
          variants: {},
          accountIds: ["fb", "tg"],
          publishAt: "2030-12-09T13:00:00.000Z",
          draft: false,
        },
      }),
    );
  });

  it("offers only Sửa once the suggested time has passed", () => {
    renderIt([
      {
        ...(suggestion as object),
        scheduledAt: "2020-01-01T00:00:00.000Z",
      } as never,
    ]);
    expect(
      screen.queryByRole("button", { name: "Duyệt và lên lịch" }),
    ).toBeNull();
    expect(screen.getByRole("link", { name: "Sửa" })).toBeTruthy();
  });

  it("Bỏ qua drops the suggestion", async () => {
    renderIt();
    fireEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    await waitFor(() => expect(state.remove).toHaveBeenCalledWith("s1"));
  });

  it("points to Cài đặt gợi ý when there is none", () => {
    renderIt([]);
    expect(screen.getByText("Chưa có gợi ý nào")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Cài đặt gợi ý/ })).toBeTruthy();
  });
});
