import "@/i18n";
import i18n from "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createStore, Provider } from "jotai";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";

const start = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/marketing-profile", () => ({
  useStartProfileDraft: () => ({ mutateAsync: start, isPending: false }),
}));

import { ProfileDraft } from "./profile-draft";

const EMPTY = {
  messages: [],
  pillars: [],
  voice: null,
  voiceFromAgent: null,
  facts: null,
  competitors: [],
  shopDates: [],
  draft: null,
} as unknown as MarketingProfileGetResponseDto;

const draft = (over: object) => ({
  status: "DONE",
  startedAt: "2026-12-25T07:00:00.000Z",
  finishedAt: "2026-12-25T07:01:00.000Z",
  website: "https://lumi.vn",
  competitors: ["https://may.vn"],
  filled: { messages: 3, pillars: 4, competitors: 1 },
  ...over,
});

const show = (profile: object = EMPTY) =>
  render(
    <Provider store={createStore()}>
      <ProfileDraft profile={profile as MarketingProfileGetResponseDto} />
    </Provider>,
  );

describe("ProfileDraft", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });
  beforeEach(() => {
    start.mockReset().mockResolvedValue({});
    localStorage.clear();
  });

  it("asks an empty profile for one link and starts the draft", async () => {
    show();

    fireEvent.change(screen.getByLabelText(/Trang web hoặc trang Facebook/), {
      target: { value: "lumi.vn" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Soạn hồ sơ" }));

    await waitFor(() =>
      expect(start).toHaveBeenCalledWith({
        website: "https://lumi.vn",
        competitors: [],
      }),
    );
  });

  it("starts with no link at all, from what the shop has in ecbot", async () => {
    show();

    fireEvent.click(screen.getByRole("button", { name: "Soạn hồ sơ" }));

    await waitFor(() =>
      expect(start).toHaveBeenCalledWith({ competitors: [] }),
    );
  });

  it("stays out of the way once the shop has written something", () => {
    const { container } = show({
      ...EMPTY,
      messages: [{ text: "Của shop", source: "USER" }],
    });

    expect(container).toBeEmptyDOMElement();
  });

  it("says it is working while the draft runs", () => {
    show({ ...EMPTY, draft: draft({ status: "RUNNING", finishedAt: null }) });

    expect(screen.getByText("AI đang soạn hồ sơ")).toBeTruthy();
  });

  it("counts what the AI filled in, until the shop closes it", () => {
    show({ ...EMPTY, draft: draft({}) });

    expect(screen.getByText(/8 mục AI đoán/)).toBeTruthy();
    expect(screen.getByText("Trụ cột: 4")).toBeTruthy();
    expect(screen.queryByText(/Từ nên dùng/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(screen.queryByTestId("profile-draft-result")).toBeNull();
  });

  it("tries a failed draft again with the same links", async () => {
    show({ ...EMPTY, draft: draft({ status: "FAILED", filled: null }) });

    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() =>
      expect(start).toHaveBeenCalledWith({
        website: "https://lumi.vn",
        competitors: ["https://may.vn"],
      }),
    );
  });

  it("brings the form back when a failed draft is closed on an empty profile", () => {
    show({ ...EMPTY, draft: draft({ status: "FAILED", filled: null }) });

    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));

    expect(screen.getByRole("button", { name: "Soạn hồ sơ" })).toBeTruthy();
  });

  it("asks for a real web link", async () => {
    show(EMPTY);

    fireEvent.change(screen.getByLabelText(/Trang web hoặc trang Facebook/), {
      target: { value: "ftp://lumi.vn" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Soạn hồ sơ" }));

    expect(
      await screen.findByText("Link chưa đúng. Ví dụ: lumi.vn"),
    ).toBeTruthy();
    expect(start).not.toHaveBeenCalled();
  });
});
