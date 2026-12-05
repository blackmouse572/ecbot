import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { ViewAgentButton } from "./view-agent-button";

describe("ViewAgentButton", () => {
  it("links the live agent to its details page", () => {
    render(
      <MemoryRouter initialEntries={["/ws/chatbot/create"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/chatbot/create"
            element={<ViewAgentButton chatbotId="bot-1" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: "agentBuilder.ui.viewAgent" }),
    ).toHaveAttribute("href", "/ws/chatbot/bot-1");
  });
});
