import "@/i18n";
import i18n from "@/i18n";
import { Form } from "@repo/ui/common-components";
import { TooltipProvider } from "@medusajs/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const update = vi.hoisted(() => vi.fn());
const profile = vi.hoisted(() => ({
  messages: [{ text: "Đồ handmade", source: "AI" }],
  pillars: [
    { name: "Sản phẩm", target: 60, posts: 3, source: "USER" },
    { name: "Mẹo dùng", target: 40, posts: 1, source: "USER" },
  ],
  voice: null,
  voiceFromAgent: null,
  facts: null,
  competitors: [],
  shopDates: [],
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/marketing-profile", () => ({
  marketingProfileKeys: { detail: () => ["profile"] },
  useMarketingProfile: () => ({ profile, isLoading: false, isError: false }),
  useUpdateMarketingProfile: () => ({ mutateAsync: update, isPending: false }),
}));

vi.mock("@/hooks/api/marketing-posts", () => ({
  useMarketingPostSuggestSettings: () => ({
    settings: { avoid: "giá sỉ" },
  }),
  useMarketingPosts: () => ({ posts: [] }),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    useRouteModal: () => ({ handleSuccess: vi.fn() }),
    RouteDrawer: Object.assign(Pass, {
      Header: Pass,
      Title: Pass,
      Description: Pass,
      Body: Pass,
      Form: ({
        form,
        children,
      }: {
        form: UseFormReturn;
        children: ReactNode;
      }) => <Form {...form}>{children}</Form>,
      Footer: Pass,
      Close: Pass,
    }),
  };
});

import { MarketingProfileEdit } from "./marketing-profile-edit";

const open = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="profile/:section" element={<MarketingProfileEdit />} />
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </QueryClientProvider>,
  );

describe("MarketingProfileEdit", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    update.mockReset().mockResolvedValue({});
  });

  it("marks a rewritten message as the shop's own and drops empty lines", async () => {
    open("/profile/messages");

    fireEvent.change(screen.getByLabelText("Thông điệp 1"), {
      target: { value: "Làm theo đơn trong 3 ngày" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        messages: [{ text: "Làm theo đơn trong 3 ngày", source: "USER" }],
      }),
    );
  });

  it("asks for pillars that add up to 100%", async () => {
    open("/profile/pillars");

    fireEvent.change(screen.getAllByLabelText("Mục tiêu")[0], {
      target: { value: "50" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    expect(
      await screen.findByText("Tổng các trụ cột phải đúng 100%."),
    ).toBeTruthy();
    expect(update).not.toHaveBeenCalled();
  });

  it("fills Không nhắc đến from the old Cài đặt gợi ý text", async () => {
    open("/profile/facts");

    expect(
      (screen.getByLabelText(/Không nhắc đến/) as HTMLInputElement).value,
    ).toBe("giá sỉ");
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        facts: {
          hotline: null,
          link: null,
          address: null,
          neverMention: "giá sỉ",
        },
      }),
    );
  });

  it("adds a competitor with only the gaps that have text", async () => {
    open("/profile/competitor");

    fireEvent.change(screen.getByLabelText("Tên shop"), {
      target: { value: "Shop Mây" },
    });
    fireEvent.change(screen.getByLabelText("Nội dung"), {
      target: { value: "Họ giao 3 ngày, shop giao trong ngày" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Thêm dòng" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        competitors: [
          expect.objectContaining({
            name: "Shop Mây",
            url: null,
            gaps: [
              { label: "WIN", text: "Họ giao 3 ngày, shop giao trong ngày" },
            ],
            source: "USER",
          }),
        ],
      }),
    );
  });

  it("saves a shop date, once a year unless unticked, and drops blank rows", async () => {
    open("/profile/dates");

    fireEvent.change(screen.getByLabelText("Tên dịp"), {
      target: { value: "Sinh nhật Lumi" },
    });
    fireEvent.change(screen.getByLabelText("Ngày"), {
      target: { value: "2027-01-08" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Thêm dịp" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        shopDates: [{ name: "Sinh nhật Lumi", month: 1, day: 8, year: null }],
      }),
    );
  });
});
