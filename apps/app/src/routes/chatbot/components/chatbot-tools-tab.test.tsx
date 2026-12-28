import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const retry = vi.fn();
const phone = vi.hoisted(() => ({ on: false }));
const list = vi.hoisted(() => ({ isError: false, empty: false }));
const tools = [
  {
    id: "t-1",
    kind: "HTTP",
    name: "Kiểm tra tồn kho",
    status: "ACTIVE",
    enabledActions: null,
    promptTokens: 300,
  },
  {
    id: "t-2",
    kind: "MCP",
    name: "Google Sheets",
    status: "NEEDS_REAUTH",
    enabledActions: null,
    toolkit: "googlesheets",
    promptTokens: 2_000,
  },
];

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string, opts?: { count?: string }) =>
      opts?.count ? `${key} ${opts.count}` : key,
    i18n: { language: "en" },
  }),
}));

vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => phone.on }));

vi.mock("@/hooks/api/tools", () => ({
  useListChatbotTools: () => ({
    tools: list.isError || list.empty ? [] : tools,
    isLoading: false,
    isError: list.isError,
  }),
  useDisableToolOnChatbot: () => ({
    disableToolOnChatbot: vi.fn(),
    isPending: false,
  }),
  useGetTool: () => ({ tool: undefined, isLoading: false }),
  useUpdateEnabledActions: () => ({
    updateEnabledActions: vi.fn(),
    isPending: false,
  }),
  useToolLogo: () => ({ logo: undefined, isLoading: false }),
}));

vi.mock("@/routes/tools/hooks/use-retry-tool-auth", () => ({
  useRetryToolAuth: () => ({ retry, isPending: false }),
}));

vi.mock("./chatbot-tool-add-drawer", () => ({
  ChatbotToolAddDrawer: () => null,
}));

import { ChatbotToolsTab } from "./chatbot-tools-tab";

const renderTab = (onOpenInvocations = vi.fn()) =>
  render(
    <MemoryRouter>
      <ChatbotToolsTab
        chatbotId="bot-1"
        workspace="ws"
        onOpenInvocations={onOpenInvocations}
      />
    </MemoryRouter>,
  );

describe("ChatbotToolsTab", () => {
  beforeEach(() => {
    retry.mockReset();
    phone.on = false;
    list.isError = false;
    list.empty = false;
    tools[0].promptTokens = 300;
    tools[1].promptTokens = 2_000;
  });

  it("titles the card with the tool count and opens recent runs from it", async () => {
    const onOpenInvocations = vi.fn();
    renderTab(onOpenInvocations);

    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("tools.chatbotTab.title");
    expect(heading).toHaveTextContent("2");
    await userEvent.click(
      screen.getByRole("button", { name: "tools.invocations.title" }),
    );
    expect(onOpenInvocations).toHaveBeenCalled();
  });

  // The fix sits on the row that needs it, like a failing channel.
  it("shows each tool's state and signs a tool in again from its row", async () => {
    renderTab();

    expect(
      screen.getByText("tools.list.filters.statusOptions.active"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("tools.list.filters.statusOptions.needsreauth"),
    ).toBeInTheDocument();
    const buttons = screen.getAllByRole("button", {
      name: "tools.chatbotTab.reauth",
    });
    expect(buttons).toHaveLength(1);
    await userEvent.click(buttons[0]);
    expect(retry).toHaveBeenCalledWith("t-2");
  });

  // Review on #917: runs are kept per agent, so they stay reachable once the
  // last tool is removed, and a list that failed shows no count.
  it("keeps recent runs reachable with no tools linked", () => {
    list.empty = true;
    renderTab();

    expect(
      screen.getByRole("button", { name: "tools.invocations.title" }),
    ).toBeInTheDocument();
  });

  it("shows no count when the tools couldn't load", () => {
    list.isError = true;
    renderTab();

    expect(screen.getByRole("heading", { level: 2 })).not.toHaveTextContent(
      "0",
    );
    expect(
      screen.getByRole("button", { name: "tools.invocations.title" }),
    ).toBeInTheDocument();
  });

  it("puts each state under the name and Remove in ⋯ on a phone", () => {
    phone.on = true;
    renderTab();

    expect(screen.queryByRole("button", { name: "actions.unlink" })).toBeNull();
    expect(
      screen.getByText("tools.list.filters.statusOptions.needsreauth"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "tools.chatbotTab.reauth" }),
    ).toBeInTheDocument();
  });

  // Review on #921: the dither marks the row, so opening the actions list
  // must not move it down to the list's bottom.
  it("keeps a tool's dither on its row, outside the actions list", async () => {
    const { container } = renderTab();
    await userEvent.click(
      screen.getByRole("button", { name: "tools.chatbotTab.expandActions" }),
    );

    const actions = container.querySelector("[role=region]");
    expect(actions).not.toBeNull();
    const dithers = container.querySelectorAll("div[aria-hidden]:has(> svg)");
    expect(dithers.length).toBeGreaterThan(0);
    for (const dither of dithers) {
      expect(dither.parentElement?.contains(actions)).toBe(false);
    }
  });

  // Each action an agent has on rides along with every message, so many of
  // them slow its answers: counted on what is on, not on the whole toolkit.
  it("flags no tool as slow while the tools it has on stay light", () => {
    renderTab();

    expect(screen.queryByText("tools.chatbotTab.slow")).toBeNull();
    expect(screen.queryByText(/tools\.chatbotTab\.slowAll/)).toBeNull();
  });

  it("flags a heavy tool on its row, without opening it, and warns for the agent", () => {
    tools[1].promptTokens = 18_600;
    renderTab();

    expect(screen.getAllByText("tools.chatbotTab.slow")).toHaveLength(1);
    expect(
      screen.getByText("tools.chatbotTab.slowAll 18,900"),
    ).toBeInTheDocument();
  });

  it("warns for the agent when light tools add up to too much", () => {
    tools[0].promptTokens = 6_000;
    tools[1].promptTokens = 6_000;
    renderTab();

    expect(screen.queryByText("tools.chatbotTab.slow")).toBeNull();
    expect(
      screen.getByText("tools.chatbotTab.slowAll 12,000"),
    ).toBeInTheDocument();
  });
});
