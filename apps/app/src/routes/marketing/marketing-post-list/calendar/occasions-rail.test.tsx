import "@/i18n";
import i18n from "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { occasionsRailAtom } from "./state";

const api = vi.hoisted(() => ({
  occasions: [] as Array<{
    date: string;
    name: string;
    shop: boolean;
    posts: number;
    suggested: number;
  }>,
  write: vi.fn(),
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/marketing-profile", () => ({
  useMarketingOccasions: () => ({
    occasions: api.occasions,
    isLoading: false,
    isError: false,
  }),
  useWriteOccasionPost: () => ({ mutateAsync: api.write, isPending: false }),
}));

import { OccasionsRail } from "./occasions-rail";

const show = (store = createStore()) => {
  render(
    <Provider store={store}>
      <MemoryRouter>
        <OccasionsRail />
      </MemoryRouter>
    </Provider>,
  );
  return store;
};

describe("OccasionsRail", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 25, 9));
    api.write.mockReset();
    api.occasions = [
      {
        date: "2026-12-26",
        name: "Ngày ship",
        shop: true,
        posts: 0,
        suggested: 0,
      },
      {
        date: "2027-01-01",
        name: "Tết Dương lịch",
        shop: false,
        posts: 2,
        suggested: 0,
      },
      {
        date: "2027-01-08",
        name: "Sinh nhật Lumi",
        shop: true,
        posts: 0,
        suggested: 1,
      },
    ];
  });

  it("says when each date is and whether a post is ready", () => {
    show();

    expect(screen.getByText("26/12 · mai")).toBeTruthy();
    expect(screen.getByText("01/01 · 7 ngày nữa")).toBeTruthy();
    expect(screen.getByText("2 bài đã hẹn giờ")).toBeTruthy();
    expect(screen.getByText("1 bài gợi ý chờ bạn duyệt")).toBeTruthy();
    expect(screen.getAllByText("Dịp của shop")).toHaveLength(2);
    // Only the date with nothing yet offers the AI button.
    expect(
      screen.getAllByRole("button", { name: "Nhờ AI viết bài" }),
    ).toHaveLength(1);
  });

  it("asks the AI for a post for that date", async () => {
    api.write.mockResolvedValue({});
    show();

    fireEvent.click(screen.getByRole("button", { name: "Nhờ AI viết bài" }));

    await waitFor(() =>
      expect(api.write).toHaveBeenCalledWith({
        date: "2026-12-26",
        name: "Ngày ship",
      }),
    );
  });

  it("closes and remembers it", () => {
    const store = show();

    fireEvent.click(screen.getByRole("button", { name: "Đóng Dịp sắp tới" }));

    expect(store.get(occasionsRailAtom)).toBe(false);
  });

  it("links to the shop's own dates", () => {
    show();

    expect(
      screen
        .getByRole("link", { name: "Thêm dịp của shop" })
        .getAttribute("href"),
    ).toBe("/profile/dates");
  });
});
