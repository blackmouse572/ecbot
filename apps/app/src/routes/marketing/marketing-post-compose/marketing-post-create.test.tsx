import "@/i18n";
import i18n from "@/i18n";
import { Form } from "@repo/ui/common-components";
import { toast, TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  create: vi.fn(),
  variants: vi.fn(),
  success: vi.fn(),
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/accounts", () => ({
  useAccounts: () => ({
    accounts: [
      {
        id: "fb",
        name: "Lumi Hà Nội",
        type: "FACEBOOK_PAGE",
        status: "ACTIVE",
      },
      { id: "ig", name: "lumi.hn", type: "INSTAGRAM_PAGE", status: "ACTIVE" },
      {
        id: "th",
        name: "lumi.threads",
        type: "THREADS_ACCOUNT",
        status: "ACTIVE",
      },
      { id: "zalo", name: "Lumi Zalo", type: "ZALO_PAGE", status: "ACTIVE" },
    ],
  }),
}));

vi.mock("@/hooks/api/marketing-posts", () => ({
  useCreateMarketingPost: () => ({
    mutateAsync: state.create,
    isPending: false,
  }),
  useUpdateMarketingPost: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useMarketingPostVariants: () => ({
    mutateAsync: state.variants,
    isPending: false,
  }),
  useUploadMarketingPostImage: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;
  return {
    useRouteModal: () => ({ handleSuccess: state.success }),
    RouteFocusModal: Object.assign(Pass, {
      Header: Pass,
      Title: Pass,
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

import { MarketingPostCreate } from "./marketing-post-create";

const renderIt = () =>
  render(
    <TooltipProvider>
      <MemoryRouter>
        <MarketingPostCreate />
      </MemoryRouter>
    </TooltipProvider>,
  );

const type = (text: string) =>
  fireEvent.change(screen.getByLabelText("Nội dung"), {
    target: { value: text },
  });
const pick = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));

describe("MarketingPostCreate", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    state.create.mockReset().mockResolvedValue({});
    state.variants.mockReset();
    state.success.mockReset();
  });

  it("offers only the accounts a post can go to, and posts now", async () => {
    renderIt();

    expect(screen.queryByRole("button", { name: /Lumi Zalo/ })).toBeNull();
    type("Hộp quà Tết 3 món");
    pick("Lumi Hà Nội");
    fireEvent.click(screen.getByRole("button", { name: "Đăng 1 bài" }));

    await waitFor(() =>
      expect(state.create).toHaveBeenCalledWith({
        text: "Hộp quà Tết 3 món",
        imageUrls: [],
        variants: {},
        accountIds: ["fb"],
        publishAt: null,
        draft: false,
      }),
    );
    expect(state.success).toHaveBeenCalled();
  });

  it("holds the post while Instagram has no photo, but still saves a draft", async () => {
    const toastError = vi.spyOn(toast, "error");
    renderIt();

    type("Hộp quà Tết");
    pick("lumi.hn");
    expect(screen.getByText("Instagram cần ít nhất một ảnh.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Đăng 1 bài" }));
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        "Có kênh chưa đăng được bài này, bạn xem phần Xem trước.",
      ),
    );
    expect(state.create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Lưu nháp" }));
    await waitFor(() =>
      expect(state.create).toHaveBeenCalledWith(
        expect.objectContaining({ draft: true, accountIds: ["ig"] }),
      ),
    );
  });

  it("keeps a channel's version its own even when cleared and typed again", async () => {
    renderIt();

    type("x".repeat(600));
    pick("lumi.threads");
    fireEvent.click(screen.getByRole("button", { name: "Sửa bản này" }));
    const box = screen.getByLabelText("Bản cho Threads");
    fireEvent.change(box, { target: { value: "" } });
    expect((box as HTMLTextAreaElement).value).toBe("");
    fireEvent.change(box, { target: { value: "Bản ngắn" } });
    fireEvent.click(screen.getByRole("button", { name: "Đăng 1 bài" }));

    await waitFor(() =>
      expect(state.create).toHaveBeenCalledWith(
        expect.objectContaining({ variants: { THREADS: "Bản ngắn" } }),
      ),
    );
  });

  it("lets AI write each channel's version, and sends the one that fits Threads", async () => {
    state.variants.mockResolvedValue({
      FACEBOOK: "Bản Facebook",
      THREADS: "Ngắn",
    });
    renderIt();

    type("x".repeat(600));
    pick("Lumi Hà Nội");
    pick("lumi.threads");
    fireEvent.click(
      screen.getByRole("button", { name: /AI viết bản cho từng kênh/ }),
    );
    await waitFor(() =>
      expect(state.variants).toHaveBeenCalledWith({
        text: "x".repeat(600),
        platforms: ["FACEBOOK", "THREADS"],
      }),
    );

    fireEvent.click(screen.getByRole("radio", { name: "Lên lịch" }));
    fireEvent.change(screen.getByLabelText("Ngày giờ đăng"), {
      target: { value: "2030-12-09T20:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lên lịch 2 bài" }));

    await waitFor(() =>
      expect(state.create).toHaveBeenCalledWith(
        expect.objectContaining({
          variants: { FACEBOOK: "Bản Facebook", THREADS: "Ngắn" },
          publishAt: new Date("2030-12-09T20:00").toISOString(),
        }),
      ),
    );
  });
});
