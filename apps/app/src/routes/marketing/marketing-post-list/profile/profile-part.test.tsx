import "@/i18n";
import i18n from "@/i18n";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Provider } from "jotai";
import { beforeAll, describe, expect, it, vi } from "vitest";

const profile = vi.hoisted(() => ({
  messages: [{ text: "Đồ handmade, làm theo đơn", source: "AI" }],
  pillars: [
    { name: "Sản phẩm", target: 60, posts: 3, source: "USER" },
    { name: "Mẹo dùng", target: 40, posts: 1, source: "USER" },
  ],
  voice: {
    personality: ["warm"],
    formality: "casual",
    addressSelf: "em",
    addressCustomer: "chị",
    emoji: true,
    use: ["xinh"],
    avoid: ["rẻ nhất"],
    right: null,
    wrong: null,
    samples: [],
  },
  voiceFromAgent: "Lumi",
  facts: null,
  competitors: [
    {
      name: "Shop Mây",
      promise: "Rẻ nhất",
      gaps: [
        { label: "WIN", text: "Shop giao trong ngày" },
        { label: "LEARN", text: "" },
      ],
      source: "USER",
    },
  ],
  shopDates: [],
  draft: null as unknown,
}));

const start = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/marketing-profile", () => ({
  useMarketingProfile: () => ({ profile, isLoading: false, isError: false }),
  useStartProfileDraft: () => ({ mutateAsync: start, isPending: false }),
}));

import { ProfilePart } from "./profile-part";

const show = (part: "messages" | "voice" | "competitors") =>
  render(
    <Provider>
      <MemoryRouter>
        <ProfilePart part={part} />
      </MemoryRouter>
    </Provider>,
  );

describe("ProfilePart", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  it("tags each message with who wrote it, and compares pillars", () => {
    show("messages");

    expect(screen.getByText("Đồ handmade, làm theo đơn")).toBeTruthy();
    expect(screen.getByText("AI đoán")).toBeTruthy();
    expect(screen.getByText("60% mục tiêu, 75% đã đăng")).toBeTruthy();
  });

  it("says the voice comes from the agent until the shop saves one", () => {
    show("voice");

    expect(screen.getByText(/Đang dùng giọng của agent Lumi/)).toBeTruthy();
    expect(screen.getByText('Xưng "em", gọi khách "chị"')).toBeTruthy();
    expect(screen.getByText("Ấm áp")).toBeTruthy();
  });

  it("lists only gaps with text, under the competitor's name", () => {
    show("competitors");

    expect(screen.getByText("Shop giao trong ngày")).toBeTruthy();
    expect(screen.getByText("Shop hơn")).toBeTruthy();
    expect(screen.queryByText("Nên học")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Sửa Shop Mây" }).getAttribute("href"),
    ).toBe("/profile/competitor?i=0");
  });
});
