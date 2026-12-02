import "@/i18n";
import i18n from "@/i18n";
import { Form } from "@repo/ui/common-components";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import type { UseFormReturn } from "react-hook-form";
import {
  MemoryRouter,
  Route,
  Routes,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const draft = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());
const save = vi.hoisted(() => vi.fn());
const previewed = vi.hoisted(() => vi.fn());
const handleSuccess = vi.hoisted(() => vi.fn());
const matched = vi.hoisted(() => ({ count: 186 }));
const listed = vi.hoisted(() => vi.fn());
// The pick-adjusted preview has not come back yet.
const pickPending = vi.hoisted(() => ({ on: false }));
// The send Nhân bản copies, when the URL names one.
const copied = vi.hoisted(() => ({ send: undefined as unknown }));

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
    // Unticking a customer of Lumi Outlet leaves 31 of its 32.
    const picking = JSON.stringify(body).includes("CustomerIds");

    if (picking && pickPending.on) {
      return { preview: undefined, isLoading: true, isError: false };
    }

    return {
      preview: {
        count: matched.count,
        excluded: { total: 22, reasons: [] },
        channels: [
          { platform: "FACEBOOK_PAGE", count: 112 },
          { platform: "ZALO_PAGE", count: 26 },
          { platform: "TELEGRAM_BOT", count: 14 },
        ],
        pages: [
          {
            accountId: "p-fb",
            name: "Lumi Skincare",
            platform: "FACEBOOK_PAGE",
            count: 80,
          },
          {
            accountId: "p-outlet",
            name: "Lumi Outlet",
            platform: "FACEBOOK_PAGE",
            count: picking ? 31 : 32,
          },
          {
            accountId: "p-zalo",
            name: "Lumi Zalo",
            platform: "ZALO_PAGE",
            count: 26,
          },
        ],
      },
      isLoading: false,
      isError: false,
    };
  },
  useMarketingAudienceCustomers: (_ws: string, body: unknown) => {
    listed(body);

    return {
      customers: [
        { id: "c1", name: "Lan Phạm", conversationCount: 1, channels: [] },
        { id: "c2", name: "Minh Trần", conversationCount: 1, channels: [] },
      ],
      count: 2,
      isLoading: false,
      isError: false,
    };
  },
  useDraftMarketingSend: () => {
    // Pending while the draft runs, like the real mutation.
    const [isPending, setPending] = useState(false);

    return {
      isPending,
      mutateAsync: (body: unknown) => {
        setPending(true);

        return Promise.resolve(draft(body)).finally(() => setPending(false));
      },
    };
  },
  useCreateMarketingSend: () => ({ mutateAsync: create, isPending: false }),
  useMarketingSend: (_ws: string, id: string) => ({
    send: id ? copied.send : undefined,
    isLoading: false,
    isError: false,
  }),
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

/** Where Gửi nhanh opened: its stage, and the send it copies. */
const QuickSendAt = () => {
  const { preset } = useParams();
  const [params] = useSearchParams();

  return <p data-testid="quick-send">{`${preset} ${params.get("from")}`}</p>;
};

const renderIt = (path = "/lumi/marketing/custom") =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/:workspaceSlug/marketing/custom"
            element={
              <StackedModalProvider onOpenChange={() => {}}>
                <MarketingSendCustom />
              </StackedModalProvider>
            }
          />
          <Route
            path="/:workspaceSlug/marketing/send/:preset"
            element={<QuickSendAt />}
          />
        </Routes>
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
    pickPending.on = false;
    copied.send = undefined;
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

  it("sends only from the pages left ticked", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Facebook: Lumi Outlet" }),
    );

    await waitFor(() =>
      expect(previewed).toHaveBeenCalledWith({
        match: "ALL",
        conditions: [
          ...ASKED_NOT_BOUGHT,
          {
            field: "PAGE",
            operator: "IN",
            values: ["p-fb", "p-zalo"],
          },
        ],
      }),
    );
  });

  it("opens a page's customers to untick, like Gửi nhanh", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");

    click("Xem khách trên Facebook: Lumi Outlet");

    expect(await screen.findByText("Khách sẽ nhận tin")).toBeTruthy();
    expect(listed).toHaveBeenLastCalledWith(
      expect.objectContaining({
        match: "ALL",
        conditions: ASKED_NOT_BOUGHT,
        accountId: "p-outlet",
      }),
    );
  });

  it("shows how many of a page's customers stay ticked", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");

    click("Xem khách trên Facebook: Lumi Outlet");
    await screen.findByText("Khách sẽ nhận tin");
    const [, lan] = screen.getAllByRole("checkbox");
    fireEvent.click(lan);
    click("Xong");

    expect(await screen.findByText("31/32")).toBeTruthy();
  });

  it("keeps a page's total while its ticked count is still loading", async () => {
    pickPending.on = true;
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");

    click("Xem khách trên Facebook: Lumi Outlet");
    await screen.findByText("Khách sẽ nhận tin");
    const [, lan] = screen.getAllByRole("checkbox");
    fireEvent.click(lan);
    click("Xong");

    expect(await screen.findByText("32")).toBeTruthy();
    expect(screen.queryByText("0/32")).toBeNull();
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

  it("does not count a page filter alone as a condition", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    await screen.findByTestId("custom-audience-count");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Facebook: Lumi Outlet" }),
    );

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
      stopOnOrder: true,
      stopOnReply: true,
    });
    expect(save).toHaveBeenCalledWith({
      match: "ALL",
      conditions: ASKED_NOT_BOUGHT,
      name: "Nhắc khách hỏi giá",
    });
    expect(handleSuccess).toHaveBeenCalledWith("/lumi/marketing/sends/s9");
  });

  const toDelivery = async () => {
    click("Hỏi giá chưa mua");
    click("Tiếp tục");
    await waitFor(() =>
      expect(screen.getByTestId("send-editor").textContent).toContain(
        "Tên khách",
      ),
    );
  };

  const openMenu = (name: string) =>
    fireEvent.pointerDown(screen.getByRole("button", { name }), {
      button: 0,
      ctrlKey: false,
    });

  it("names the send after the offer", async () => {
    renderIt();
    click("Hỏi giá chưa mua");
    click("Tiếp tục");
    fireEvent.change(await screen.findByRole("textbox", { name: /Ưu đãi/ }), {
      target: { value: "Giảm 10% tuần này" },
    });
    await waitFor(() =>
      expect(screen.getByTestId("send-editor").textContent).toContain(
        "Tên khách",
      ),
    );
    click("Tiếp tục");

    expect(
      (
        (await screen.findByRole("textbox", {
          name: "Tên",
        })) as HTMLInputElement
      ).value,
    ).toBe("Giảm 10% tuần này");
  });

  it("holds Tiếp tục while Ecbot writes Tin 1", async () => {
    draft.mockReturnValue(new Promise(() => {}));
    renderIt();

    click("Hỏi giá chưa mua");
    click("Tiếp tục");

    await waitFor(() => expect(draft).toHaveBeenCalled());
    expect(
      screen.getByRole("button", { name: "Tiếp tục" }).hasAttribute("disabled"),
    ).toBe(true);
  });

  it("opens and marks the Tin that still needs text", async () => {
    renderIt();
    await toDelivery();

    click("Thêm tin");
    fireEvent.click(screen.getByRole("tab", { name: "Tin 1" }));
    click("Tiếp tục");

    const tin2 = await screen.findByRole("tab", { name: "Tin 2" });

    await waitFor(() =>
      expect(tin2.getAttribute("aria-selected")).toBe("true"),
    );
    expect(tin2.getAttribute("aria-invalid")).toBe("true");
    expect(
      screen.getByRole("tab", { name: "Tin 1" }).getAttribute("aria-invalid"),
    ).toBe("false");
  });

  it("sends buttons, and Tin 2 a day later to whoever has not replied", async () => {
    renderIt();
    await toDelivery();

    click("Thêm nút");
    fireEvent.change(screen.getByLabelText("Chữ trên nút"), {
      target: { value: "Nhận mã" },
    });
    fireEvent.change(screen.getByLabelText("Bot gửi gì khi khách bấm"), {
      target: { value: "Mã của bạn là LUMI10" },
    });

    // Tin 2 has no text yet, so Tin nhắn waits for it.
    click("Thêm tin");
    click("Tiếp tục");
    expect(await screen.findByText("Tin 2")).toBeTruthy();
    expect(screen.queryByLabelText("Tên")).toBeNull();

    click("Bỏ Tin 2");
    click("Tiếp tục");
    fireEvent.change(await screen.findByLabelText("Tên"), {
      target: { value: "Nhắc khách hỏi giá" },
    });
    click("Bật tự gửi");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          buttons: [{ label: "Nhận mã", reply: "Mã của bạn là LUMI10" }],
        }),
      ),
    );
    // Tin 1 alone, once, needs no steps.
    expect(create.mock.calls[0][0]).not.toHaveProperty("steps");
    expect(create.mock.calls[0][0]).not.toHaveProperty("followUps");
  });

  it("asks for a label on Gắn nhãn before creating", async () => {
    renderIt();
    await toDelivery();
    click("Tiếp tục");
    fireEvent.change(await screen.findByLabelText("Tên"), {
      target: { value: "Nhắc khách hỏi giá" },
    });

    openMenu("Thêm bước");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Gắn nhãn" }));
    click("Bật tự gửi");

    expect(await screen.findByText("Chọn nhãn cho bước Gắn nhãn")).toBeTruthy();
    expect(create).not.toHaveBeenCalled();
  });

  it("reorders the steps inside a branch with the arrow keys", async () => {
    renderIt();
    await toDelivery();
    click("Tiếp tục");
    fireEvent.change(await screen.findByLabelText("Tên"), {
      target: { value: "Nhắc khách hỏi giá" },
    });

    const addTo = async (menu: number, name: string) => {
      fireEvent.pointerDown(
        screen.getAllByRole("button", { name: "Thêm bước" })[menu],
        { button: 0, ctrlKey: false },
      );
      fireEvent.click(await screen.findByRole("menuitem", { name }));
    };

    await addTo(0, "Nếu khách đã trả lời");
    // Có, Chưa, then the main list.
    await addTo(1, "Chờ");
    await addTo(1, "Chuyển cho nhân viên");

    const handles = screen.getAllByRole("button", {
      name: "Kéo hoặc dùng phím mũi tên để đổi thứ tự trong nhánh Chưa",
    });

    fireEvent.keyDown(handles[handles.length - 1], { key: "ArrowUp" });
    click("Bật tự gửi");

    await waitFor(() =>
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          steps: [
            { type: "SEND", message: 0 },
            {
              type: "IF_REPLIED",
              yes: [],
              no: [{ type: "HANDOVER" }, { type: "WAIT", hours: 24 }],
            },
          ],
        }),
      ),
    );
  });

  it("warns when a later Tin lands past the 24 hour window", async () => {
    renderIt();
    await toDelivery();
    click("Tiếp tục");
    await screen.findByLabelText("Tên");

    openMenu("Thêm bước");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Chờ" }));
    fireEvent.change(screen.getByRole("spinbutton", { name: "Chờ" }), {
      target: { value: "30" },
    });
    openMenu("Thêm bước");
    fireEvent.click(await screen.findByRole("menuitem", { name: "Gửi tin" }));

    // Only the channels this audience is on: Facebook, not Zalo (48 giờ).
    expect(await screen.findByRole("note")).toBeTruthy();
    expect(screen.getByRole("note").textContent).toContain("30 giờ");
    expect(screen.getByRole("note").textContent).toContain("Facebook");
    expect(screen.getByRole("note").textContent).not.toContain("Zalo");
  });
  describe("Nhân bản", () => {
    const COPIED = {
      id: "s1",
      name: "Nhắc khách hỏi giá",
      mode: "ONCE",
      text: "Chào {name}, bạn còn quan tâm không?",
      imageUrl: null,
      buttons: [{ label: "Nhận mã", reply: "Mã của bạn là LUMI10" }],
      followUps: [],
      steps: null,
      stopOnOrder: true,
      stopOnReply: false,
      match: "ALL",
      conditions: ASKED_NOT_BOUGHT,
    };

    it("fills in the send being copied, without drafting again", async () => {
      copied.send = COPIED;
      renderIt("/lumi/marketing/custom?from=s1");

      expect(screen.getByText(/Bản sao của "Nhắc khách hỏi giá"/)).toBeTruthy();
      await waitFor(() =>
        expect(previewed).toHaveBeenCalledWith({
          match: "ALL",
          conditions: ASKED_NOT_BOUGHT,
        }),
      );

      click("Tiếp tục");
      await waitFor(() =>
        expect(screen.getByTestId("send-editor").textContent).toContain(
          "Tên khách",
        ),
      );
      expect(draft).not.toHaveBeenCalled();

      click("Tiếp tục");
      expect(
        ((await screen.findByLabelText("Tên")) as HTMLInputElement).value,
      ).toBe("Nhắc khách hỏi giá (bản sao)");
      click("Gửi ngay");

      await waitFor(() =>
        expect(create).toHaveBeenCalledWith({
          match: "ALL",
          conditions: ASKED_NOT_BOUGHT,
          name: "Nhắc khách hỏi giá (bản sao)",
          mode: "ONCE",
          text: "Chào {name}, bạn còn quan tâm không?",
          buttons: [{ label: "Nhận mã", reply: "Mã của bạn là LUMI10" }],
          stopOnOrder: true,
          stopOnReply: false,
        }),
      );
    });

    it("copies a Gửi nhanh send in Gửi nhanh", async () => {
      copied.send = { ...COPIED, preset: "ASKED_PRICE" };
      renderIt("/lumi/marketing/custom?from=s1");

      expect((await screen.findByTestId("quick-send")).textContent).toBe(
        "ASKED_PRICE s1",
      );
    });
  });
});
