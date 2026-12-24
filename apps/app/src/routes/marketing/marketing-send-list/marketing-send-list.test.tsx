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
  params: [] as unknown[],
  batch: vi.fn(),
  update: vi.fn(),
  prompt: vi.fn(),
  phone: false,
}));

vi.mock("@medusajs/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@medusajs/ui")>()),
  usePrompt: () => state.prompt,
}));

vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => state.phone,
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/marketing-sends", () => ({
  useBatchSetMarketingSendsActive: () => ({ mutateAsync: state.batch }),
  useUpdateMarketingSend: (_workspace: string, id: string) => ({
    mutateAsync: (body: unknown) => state.update(id, body),
  }),
  useMarketingSends: (_workspace: string, params: { page: number }) => {
    state.params.push(params);
    // Page 2 holds one more auto-send, already off.
    if (params.page === 2) {
      return {
        sends: [
          {
            id: "s3",
            name: "Nhắc khách mua lại",
            mode: "AUTO",
            active: false,
            text: "",
            imageUrl: null,
            preset: "REPURCHASE",
            createdAt: "2026-11-03T09:00:00.000Z",
            stats: {
              queued: 0,
              sent: 0,
              failed: 0,
              skipped: 0,
              replied: 0,
              ordered: 0,
              revenue: 0,
              optedOut: 0,
              lastSentAt: null,
            },
          },
        ],
        count: 21,
        isLoading: false,
        isError: false,
      };
    }

    return {
      sends: [
        {
          id: "s1",
          name: "Chào khách mới",
          mode: "AUTO",
          active: false,
          text: "",
          imageUrl: null,
          preset: "NEW",
          createdAt: "2026-11-01T09:00:00.000Z",
          stats: {
            queued: 0,
            sent: 8,
            failed: 0,
            skipped: 0,
            replied: 2,
            ordered: 1,
            revenue: 0,
            optedOut: 0,
            lastSentAt: null,
          },
        },
        {
          id: "s2",
          name: "Mời khách cũ quay lại",
          mode: "ONCE",
          active: true,
          text: "",
          imageUrl: null,
          preset: "WIN_BACK",
          createdAt: "2026-11-02T09:00:00.000Z",
          stats: {
            queued: 3,
            sent: 4,
            failed: 0,
            skipped: 0,
            replied: 0,
            ordered: 0,
            revenue: 0,
            optedOut: 0,
            lastSentAt: null,
          },
        },
        {
          id: "s4",
          name: "Khách sỉ Hà Nội",
          mode: "ONCE",
          active: true,
          text: "",
          imageUrl: null,
          createdAt: "2026-11-04T09:00:00.000Z",
          stats: {
            queued: 0,
            sent: 37,
            failed: 2,
            skipped: 0,
            replied: 12,
            ordered: 0,
            revenue: 0,
            optedOut: 0,
            lastSentAt: "2026-11-04T09:05:00.000Z",
          },
        },
        {
          id: "s5",
          name: "Nhắc khách hỏi giá",
          mode: "AUTO",
          active: true,
          text: "",
          imageUrl: null,
          preset: "ASKED_PRICE",
          createdAt: "2026-11-05T09:00:00.000Z",
          stats: {
            queued: 0,
            sent: 46,
            failed: 0,
            skipped: 0,
            replied: 19,
            ordered: 0,
            revenue: 0,
            optedOut: 0,
            lastSentAt: null,
          },
        },
      ],
      count: 21,
      isLoading: false,
      isError: false,
    };
  },
}));

import { AbilityProvider, PolicyAbilityFactory } from "@repo/auth";
import { MarketingSendList } from "./marketing-send-list";

const owner = PolicyAbilityFactory.createForMember(
  [{ action: ["manage"], subject: "MARKETING" }] as Parameters<
    typeof PolicyAbilityFactory.createForMember
  >[0],
  "WORKSPACE_MEMBER",
);

const renderIt = (path = "/lumi/marketing/sends") =>
  render(
    <AbilityProvider ability={owner}>
      <HelmetProvider>
        <TooltipProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route
                path="/:workspaceSlug/marketing/sends"
                element={<MarketingSendList />}
              />
              <Route
                path="/:workspaceSlug/marketing/custom"
                element={<p>Tạo tuỳ chỉnh</p>}
              />
            </Routes>
          </MemoryRouter>
        </TooltipProvider>
      </HelmetProvider>
    </AbilityProvider>,
  );

describe("MarketingSendList", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    state.params = [];
    state.phone = false;
    state.batch.mockReset().mockResolvedValue({ succeeded: [], failed: [] });
    state.update.mockReset().mockResolvedValue({});
    state.prompt.mockReset().mockResolvedValue(true);
  });

  it("lists each send with who it is for, how it goes out and its state", () => {
    renderIt();

    expect(screen.getByText("Chào khách mới")).toBeTruthy();
    expect(screen.getAllByText("Tự động mỗi ngày")).toHaveLength(2);
    expect(screen.getByText("Đã dừng")).toBeTruthy();
    expect(screen.getByText("25%")).toBeTruthy();
    // Still going out: sent so far against all it will send.
    expect(screen.getByText("Đang gửi")).toBeTruthy();
    expect(screen.getByText("4 / 7")).toBeTruthy();
    // A send with picked conditions instead of a stage.
    expect(screen.getByText("Tùy chỉnh")).toBeTruthy();
    expect(screen.getByText("Lỗi 2 tin")).toBeTruthy();
    expect(screen.getAllByText(/^Một lần, /)).toHaveLength(2);
  });

  it("creates a campaign from the button in the header", () => {
    renderIt();

    expect(
      screen.getByRole("link", { name: "Tạo chiến dịch" }).getAttribute("href"),
    ).toBe("/lumi/marketing/custom");
  });

  it("filters by how a send goes out", () => {
    renderIt("/lumi/marketing/sends?mode=ONCE");

    expect(state.params.at(-1)).toMatchObject({ mode: "ONCE" });
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("duplicates the one ticked send, a one-off send too", async () => {
    renderIt();

    // The header box, then one per row in order: s2 is a one-off send.
    fireEvent.click(screen.getAllByRole("checkbox")[2]);

    // Tắt / Bật lại are only for auto-sends.
    expect(screen.queryByRole("button", { name: /tự gửi/ })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /^Nhân bản/ }));

    expect(await screen.findByText("Tạo tuỳ chỉnh")).toBeTruthy();
  });

  it("turns back on only the auto-sends ticked across pages", async () => {
    renderIt();

    // s2, a one-off send, on page 1; then s3, an auto-send, on page 2.
    fireEvent.click(screen.getAllByRole("checkbox")[2]);
    fireEvent.click(screen.getByRole("button", { name: "Tiếp" }));
    await screen.findByText("Nhắc khách mua lại");
    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    fireEvent.click(
      await screen.findByRole("button", { name: /Bật lại tự gửi/ }),
    );

    await waitFor(() =>
      expect(state.batch).toHaveBeenCalledWith({ ids: ["s3"], active: true }),
    );
  });

  it("duplicates only one send at a time", async () => {
    renderIt();

    fireEvent.click(screen.getAllByRole("checkbox")[1]);
    fireEvent.click(screen.getAllByRole("checkbox")[2]);

    const duplicate = await screen.findByRole("button", { name: /^Nhân bản/ });
    expect(duplicate.getAttribute("aria-disabled")).toBe("true");
    expect(duplicate.getAttribute("title")).toBe("Chọn 1 lượt để nhân bản");

    fireEvent.click(duplicate);
    expect(screen.queryByText("Tạo tuỳ chỉnh")).toBeNull();
  });

  it("offers only the action that fits the ticked sends", async () => {
    renderIt();

    // s1 is an auto-send that is already off.
    fireEvent.click(screen.getAllByRole("checkbox")[1]);

    expect(
      await screen.findByRole("button", { name: /Bật lại tự gửi/ }),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Tắt tự gửi/ })).toBeNull();
  });

  it("turns an auto-send back on from its switch at once", async () => {
    renderIt();

    fireEvent.click(screen.getByRole("switch", { name: "Đã dừng" }));

    await waitFor(() =>
      expect(state.update).toHaveBeenCalledWith("s1", { active: true }),
    );
    expect(state.prompt).not.toHaveBeenCalled();
  });

  it("asks before an auto-send stops from its switch", async () => {
    state.prompt.mockResolvedValueOnce(false);
    renderIt();

    const running = screen.getByRole("switch", { name: "Đang chạy" });
    fireEvent.click(running);
    await waitFor(() => expect(state.prompt).toHaveBeenCalledTimes(1));
    expect(state.update).not.toHaveBeenCalled();

    fireEvent.click(running);
    await waitFor(() =>
      expect(state.update).toHaveBeenCalledWith("s5", { active: false }),
    );
  });

  it("gives a one-off send its state instead of a switch", () => {
    renderIt();

    // s1 and s5 are the only auto-sends.
    expect(screen.getAllByRole("switch")).toHaveLength(2);
    expect(screen.getByText("Lỗi 2 tin")).toBeTruthy();
  });

  it("shows a card per send on a phone", () => {
    state.phone = true;
    renderIt();

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("Đã gửi 8 · Trả lời 25%")).toBeTruthy();
    // Still going out: sent so far against all it will send.
    expect(screen.getByText("Đã gửi 4 / 7 · Trả lời 0%")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: /Nhắc khách hỏi giá/ })
        .getAttribute("href"),
    ).toBe("/lumi/marketing/sends/s5");
    expect(screen.getAllByRole("switch")).toHaveLength(2);
  });

  it("sorts by the order in the URL", () => {
    renderIt("/lumi/marketing/sends?order=-name");

    expect(state.params.at(-1)).toMatchObject({
      orderBy: "name",
      orderDirection: "DESC",
    });
  });

  it("filters by stage and on/off, keeping one-off sends out of on/off", () => {
    renderIt("/lumi/marketing/sends?preset=ASKED_PRICE,NEW&active=false");

    expect(state.params.at(-1)).toMatchObject({
      preset: "ASKED_PRICE,NEW",
      active: "false",
      mode: "AUTO",
    });
  });
});
