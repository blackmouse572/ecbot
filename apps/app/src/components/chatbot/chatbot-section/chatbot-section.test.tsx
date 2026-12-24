import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@/i18n";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/api", () => ({
  useChatbot: () => ({
    isLoading: false,
    chatbot: {
      id: "bot-1",
      name: "Lumi",
      status: "ACTIVE",
      type: "restaurant",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-02T00:00:00.000Z",
    },
  }),
}));

import { ChatbotSection } from "./chatbot-section";

describe("ChatbotSection", () => {
  it("shows the agent in one row: face, name, type and status", () => {
    render(
      <MemoryRouter initialEntries={["/acme/accounts/acc-1"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/accounts/:id"
            element={<ChatbotSection chatbotId="bot-1" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Lumi")).toBeInTheDocument();
    expect(screen.getByText("Restaurant")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.queryByText("Created")).toBeNull();
    expect(screen.getByRole("link", { name: "Open agent" })).toHaveAttribute(
      "href",
      "/acme/chatbot/bot-1",
    );
  });
});
