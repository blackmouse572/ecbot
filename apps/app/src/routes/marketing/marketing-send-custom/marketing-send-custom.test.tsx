import "@/i18n";
import i18n from "@/i18n";
import { Form } from "@repo/ui/common-components";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const draft = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn());
const previewed = vi.hoisted(() => vi.fn());
const handleSuccess = vi.hoisted(() => vi.fn());
const matched = vi.hoisted(() => ({ count: 186 }));
const listed = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/marketing-sends", () => ({
  useMarketingAudiencePreview: (
    _ws: string,
    body: unknown,
    options?: { enabled?: boolean },
  ) => {
    if (options?.enabled === false) {
      return { preview: undefined, isLoading: false, isError: false };
    }

    previewed(body);

    return {
      preview: {
        count: matched.count,
        excluded: { total: 22, reasons: [] },
        channels: [
          { platform: "FACEBOOK_PAGE", count: 112 },
          { platform: "ZALO_PAGE", count: 26 },
          { platform: "TELEGRAM_BOT", count: 14 },
        ],
      },
      isLoading: false,
      isError: false,
    };
  },
  useMarketingAudienceCustomers: (_ws: string, body: unknown) => {
    listed(body);

    return {
      customers: [],
      count: 0,
      isLoading: false,
      isError: false,
    };
  },
  useDraftMarketingSend: () => ({ mutateAsync: draft, isPending: false }),
  useCreateMarketingSend: () => ({ mutateAsync: create, isPending: false }),
}));

vi.mock("@/hooks/api/marketing-audiences", () => ({
  useMarketingSavedAudiences: () => ({ audiences: [], isLoading: false }),
  useCreateMarketingSavedAudience: () => ({
    mutateAsync: save,
    isPending: false,
  }),
}));

vi.mock("@/hooks/api/marketing-settings", () => ({
  useMarketingSettings: () => ({
    settings: { sendFrom: "09:00", sendTo: "20:00" },
  }),
}));

vi.mock("@/hooks/api/product-groups", () => ({
  useProductGroups: () => ({ groups: [] }),
}));

vi.mock("@/hooks/api/customer-tags", () => ({
  useCustomerTagList: () => ({ tags: [] }),
}));

vi.mock("@/components/modals", () => {
  const Pass = ({ children }: { children?: ReactNode }) => <>{children}</>;

  return {
    useRouteModal: () => ({ handleSuccess }),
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

import { StackedModalProvider } from "@/components/modals/stacked-modal-provider";
import { MarketingSendCustom } from "./marketing-send-custom";

const renderIt = () =>
  render(
    <TooltipProvider>
      <MemoryRouter>
        <StackedModalProvider onOpenChange={() => {}}>
          <MarketingSendCustom />
        </StackedModalProvider>
      </MemoryRouter>
    </TooltipProvider>,
  );

const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

const ASKED_NOT_BOUGHT = [
  { field: "STAGE", operator: "IN", values: ["ASKED_PRICE"] },
  { field: "ORDERED_AFTER_PRICE", operator: "NO" },
];

describe("MarketingSendCustom", () => {
  beforeAll(async () => {
    Element.prototype.scroll = vi.fn();
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    vi.clearAllMocks();
    matched.count = 186;
    draft.mockResolvedValue({ text: "Chào {name}, bạn còn quan tâm không?" });
    create.mockResolvedValue({ id: "s9" });
    save.mockResolvedValue({ id: "a1" });
  });

  it("counts who a template reaches, by channel", async () => {
    renderIt();

    click("Hỏi giá chưa mua");

    await waitFor(() =>
      expect(previewed).toHaveBeenCalledWith({
        match: "ALL",
        conditions: ASKED_NOT_BOUGHT,
      }),
    );
    expect(screen.getByTestId("custom-audience-count").textContent).toBe(
      "186 khách",
    );
    expect(screen.getByText("Đã bỏ 22 khách không nên nhận tin.")).toBeTruthy();
  });

  it("shows an empty state until a row has a value, and when nobody matches", async () => {
    renderIt();

    expect(screen.getByText("Chưa đếm khách")).toBeTruthy();

    matched.count = 0;
    click("Hỏi giá chưa mua");

    expect(await screen.findByText("Không có khách nào khớp")).toBeTruthy();
  });

  it("sends only on the channels left ticked", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");

    fireEvent.click(screen.getByRole("checkbox", { name: "Telegram" }));

    await waitFor(() =>
      expect(previewed).toHaveBeenCalledWith({
        match: "ALL",
        conditions: [
          ...ASKED_NOT_BOUGHT,
          {
            field: "CHANNEL",
            operator: "IN",
            values: ["FACEBOOK_PAGE", "ZALO_PAGE"],
          },
        ],
      }),
    );
  });

  it("opens a channel's customers to untick, like Gửi nhanh", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");

    click("Xem khách trên Zalo");

    expect(await screen.findByText("Khách sẽ nhận tin")).toBeTruthy();
    expect(listed).toHaveBeenLastCalledWith(
      expect.objectContaining({
        match: "ALL",
        conditions: ASKED_NOT_BOUGHT,
        platform: "ZALO_PAGE",
      }),
    );
  });

  it("stays on Gửi cho ai until each row has a value", async () => {
    renderIt();

    click("Tiếp tục");

    expect(await screen.findByText("Chọn ít nhất một giá trị")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Chọn" }).getAttribute("aria-invalid"),
    ).toBe("true");
    expect(draft).not.toHaveBeenCalled();
  });

  it("does not count a channel filter alone as a condition", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");
    fireEvent.click(screen.getByRole("checkbox", { name: "Telegram" }));

    for (const remove of screen.getAllByRole("button", {
      name: "Bỏ điều kiện",
    })) {
      fireEvent.click(remove);
    }

    click("Tiếp tục");

    expect(await screen.findByText("Thêm ít nhất một điều kiện")).toBeTruthy();
    expect(draft).not.toHaveBeenCalled();
  });

  it("drafts for the audience, then creates the send and saves the audience", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    fireEvent.click(
      screen.getByRole("switch", { name: "Lưu thành tệp khách" }),
    );

    click("Tiếp tục");
    await waitFor(() =>
      expect(draft).toHaveBeenCalledWith(
        expect.objectContaining({
          match: "ALL",
          conditions: ASKED_NOT_BOUGHT,
          tone: "FRIENDLY",
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId("send-editor").textContent).toContain(
        "Tên khách",
      ),
    );

    click("Tiếp tục");
    fireEvent.change(await screen.findByLabelText("Tên"), {
      target: { value: "Nhắc khách hỏi giá" },
    });
    click("Bật tự gửi");

    await waitFor(() => expect(handleSuccess).toHaveBeenCalled());
    expect(create).toHaveBeenCalledWith({
      match: "ALL",
      conditions: ASKED_NOT_BOUGHT,
      name: "Nhắc khách hỏi giá",
      mode: "AUTO",
      text: "Chào {name}, bạn còn quan tâm không?",
      excludedCustomerIds: [],
    });
    expect(save).toHaveBeenCalledWith({
      match: "ALL",
      conditions: ASKED_NOT_BOUGHT,
      name: "Nhắc khách hỏi giá",
    });
    expect(handleSuccess).toHaveBeenCalledWith("/lumi/marketing/sends/s9");
  });
});
