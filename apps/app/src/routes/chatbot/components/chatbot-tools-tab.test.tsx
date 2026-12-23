import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const retry = vi.fn();
const tools = [
  {
    id: "t-1",
    kind: "HTTP",
    name: "Kiểm tra tồn kho",
    status: "ACTIVE",
    enabledActions: null,
  },
  {
    id: "t-2",
    kind: "MCP",
    name: "Google Sheets",
    status: "NEEDS_REAUTH",
    enabledActions: null,
    toolkit: "googlesheets",
  },
];

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/api/tools", () => ({
  useListChatbotTools: () => ({ tools, isLoading: false, isError: false }),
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
  beforeEach(() => retry.mockReset());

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
});
