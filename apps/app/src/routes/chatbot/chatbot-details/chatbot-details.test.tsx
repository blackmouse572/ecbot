import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ on: false }));

vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => phone.on }));
vi.mock("@/hooks/api", () => ({
  useChatbot: () => ({
    chatbot: { id: "bot-1", name: "Lumi", status: "active", accounts: [] },
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/api/knowledge-base", () => ({
  useChatbotKnowledgeItems: () => ({ items: [] }),
}));
vi.mock("@/modules/auth", () => ({ useAuthToken: () => "token" }));
vi.mock("./components", () => {
  const Nothing = () => null;
  return {
    AccountList: Nothing,
    ChatbotCapabilitiesSection: Nothing,
    ChatbotChannelSection: Nothing,
    ChatbotGeneralKnowledgeSection: Nothing,
    ChatbotHandoffSection: Nothing,
    ChatbotLanguageSection: Nothing,
    ChatbotMessagesSection: Nothing,
    ChatbotNextStepsSection: Nothing,
    ChatbotProfileSection: Nothing,
    ChatbotSettingsSection: Nothing,
    ChatbotStatsSection: Nothing,
    ChatbotGeneralSection: ({
      chatButton,
      children,
    }: {
      chatButton?: ReactNode;
      children?: ReactNode;
    }) => (
      <header>
        {chatButton}
        {children}
      </header>
    ),
  };
});
vi.mock("./components/chatbot-share-dialog", () => ({
  ChatbotShareDialog: () => null,
}));
vi.mock("./components/chatbot-unanswered-alert", () => ({
  ChatbotUnansweredAlert: () => null,
}));
vi.mock("../../../components/ai-chat/ai-chat-card", () => ({
  AIChatCard: ({ renderHeaderEnd }: { renderHeaderEnd?: ReactNode }) => (
    <section aria-label="test chat">{renderHeaderEnd}</section>
  ),
}));
// The page holds the chat session; the stubbed card doesn't use it.
vi.mock("../../../components/ai-chat/ai-chat-provider", () => ({
  AIChatProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock("react-router-dom", async () => ({
  ...(await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  )),
  useLoaderData: () => undefined,
}));

import { ChatbotDetails } from "./chatbot-details";

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/acme/chatbot/bot-1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/chatbot/:id"
          element={<ChatbotDetails />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("ChatbotDetails", () => {
  beforeEach(() => {
    localStorage.clear();
    phone.on = false;
  });

  it("keeps Chat thử beside the tabs, and folds it into a header button", () => {
    renderPage();
    expect(
      screen.getByRole("region", { name: "test chat" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Hide Test Chat" }));

    expect(screen.queryByRole("region", { name: "test chat" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Test Chat" }));
    expect(
      screen.getByRole("region", { name: "test chat" }),
    ).toBeInTheDocument();
  });

  it("remembers that Chat thử was folded", () => {
    localStorage.setItem("chatbot.testChatOpen", "false");
    renderPage();

    expect(screen.queryByRole("region", { name: "test chat" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Test Chat" }),
    ).toBeInTheDocument();
  });

  it("opens Chat thử from the header on a phone", () => {
    phone.on = true;
    renderPage();
    expect(screen.queryByRole("region", { name: "test chat" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Test Chat" }));

    expect(
      screen.getByRole("region", { name: "test chat" }),
    ).toBeInTheDocument();
  });
});
