import "@/i18n";
import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

const setOn = vi.hoisted(() => vi.fn());
const runPages = vi.hoisted(() => [] as number[]);

const tool = {
  id: "8d1c0b7e-0000-4000-8000-000000000001",
  kind: "HTTP",
  displayName: "Tra đơn KiotViet",
  description: "Bot tra trạng thái giao hàng khi khách hỏi đơn.",
  status: "ACTIVE",
  httpMethod: "GET",
  httpUrl: "https://public.kiotapi.com/orders",
  httpInputSchema: {
    type: "object",
    properties: { ma_don: { type: "string" }, sdt: { type: "string" } },
    required: ["ma_don"],
  },
  timeoutMs: 30000,
  maxRetries: 2,
};

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/chatbot", () => ({
  useChatbots: () => ({
    chatbots: [
      { id: "c-1", name: "Moc", type: "cosmetics" },
      { id: "c-2", name: "Lumi tư vấn", type: "cosmetics" },
    ],
  }),
}));
vi.mock("@/hooks/api/tools", () => ({
  getToolkitSlug: () => undefined,
  useGetTool: () => ({ tool, isLoading: false, isError: false }),
  useGetToolkitDetail: () => ({}),
  useToolLogo: () => ({ logo: undefined, isLoading: false }),
  useDeleteTool: () => ({ deleteTool: vi.fn(), isPending: false }),
  useReauth: () => ({ reauth: vi.fn(), isPending: false }),
  useTestSavedTool: () => ({ testTool: vi.fn(), isPending: false }),
  useSetToolOnChatbot: () => ({ mutate: setOn, isPending: false }),
  useToolActivity: () => ({
    activity: {
      stats: { total: 41, success: 39, error: 1, timeout: 1 },
      chatbotIds: ["c-1"],
    },
  }),
  useToolRuns: (_workspace: string, _toolId: string, page: number) => {
    runPages.push(page);
    return {
      count: 41,
      isLoading: false,
      isError: false,
      runs: [
        {
          id: "r-1",
          chatbotId: "c-1",
          conversationId: "conv-1",
          status: "SUCCESS",
          inputArgs: { ma_don: "DH-261205", sdt: "0903123456" },
          durationMs: 420,
          createdAt: "2026-12-07T05:33:00Z",
        },
        {
          id: "r-2",
          chatbotId: "c-1",
          status: "TIMEOUT",
          inputArgs: {},
          errorMessage: "KiotViet không trả lời sau 30 giây",
          durationMs: 30000,
          createdAt: "2026-12-07T04:33:00Z",
        },
      ],
    };
  },
}));

import { ToolDetail } from "./tool-detail";

const renderIt = () =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={[`/lumi/tools/${tool.id}`]}>
        <Routes>
          <Route
            path="/:workspaceSlug/tools/:toolId"
            element={<ToolDetail />}
          />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>,
  );

describe("ToolDetail", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  it("opens with what the tool does, not its id", () => {
    renderIt();

    expect(
      screen.getByRole("heading", { name: tool.displayName }),
    ).toBeTruthy();
    expect(screen.getByText(tool.description)).toBeTruthy();
    expect(screen.queryByText(tool.id)).toBeNull();
  });

  it("lists last week's runs, a failure with its reason", () => {
    renderIt();

    expect(screen.getByText("7 ngày: 41 lần, 2 lỗi")).toBeTruthy();
    expect(screen.getByText("ma_don: DH-261205, sdt: 0903123456")).toBeTruthy();
    expect(screen.getByText("KiotViet không trả lời sau 30 giây")).toBeTruthy();
  });

  it("pages through every run, 10 at a time", () => {
    runPages.length = 0;
    renderIt();

    expect(screen.getByText("10 của 41 kết quả")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tiếp" }));

    expect(runPages.at(-1)).toBe(2);
  });

  it("opens a run's details: what the bot sent, how long, and its chat", () => {
    renderIt();

    fireEvent.click(
      screen.getByRole("button", {
        name: /ma_don: DH-261205, sdt: 0903123456/,
      }),
    );
    const dialog = screen.getByRole("dialog");

    expect(within(dialog).getByText("ma_don")).toBeTruthy();
    expect(within(dialog).getByText("DH-261205")).toBeTruthy();
    expect(within(dialog).getByText("0903123456")).toBeTruthy();
    expect(within(dialog).getByText("0,42 giây")).toBeTruthy();
    expect(within(dialog).getByText("Thành công")).toBeTruthy();
    expect(
      within(dialog).getByRole("link", { name: "Mở hội thoại" }),
    ).toHaveAttribute("href", "/lumi/conversations/conv-1");
  });

  it("shows why a run failed in its details", () => {
    renderIt();

    fireEvent.click(
      screen.getByRole("button", { name: /KiotViet không trả lời/ }),
    );
    const dialog = screen.getByRole("dialog");

    expect(
      within(dialog).getByText("KiotViet không trả lời sau 30 giây"),
    ).toBeTruthy();
    expect(within(dialog).getByText("30 giây")).toBeTruthy();
    expect(
      within(dialog).queryByRole("link", { name: "Mở hội thoại" }),
    ).toBeNull();
  });

  it("turns the tool on for an agent from its switch", () => {
    renderIt();

    expect(screen.getByRole("switch", { name: "Bật cho Moc" })).toBeChecked();
    fireEvent.click(
      screen.getByRole("switch", { name: "Bật cho Lumi tư vấn" }),
    );

    expect(setOn).toHaveBeenCalledWith(
      { chatbotId: "c-2", on: true },
      expect.anything(),
    );
  });

  it("says how it is called in words", () => {
    renderIt();
    const call = screen.getByRole("heading", { name: "Cách gọi" })
      .parentElement!.parentElement!;

    expect(
      within(call).getByText("GET https://public.kiotapi.com/orders"),
    ).toBeTruthy();
    expect(within(call).getByText("ma_don (bắt buộc), sdt")).toBeTruthy();
    expect(within(call).getByText("Chờ 30 giây, thử lại 2 lần")).toBeTruthy();
  });
});
