import { render, screen } from "@testing-library/react";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, o?: { count?: number }) =>
      o?.count === undefined ? key : `${key}:${o.count}`,
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ enabled: true }),
}));

import {
  buildQuestionGroups,
  createProfile,
  type AgentProfile,
} from "@repo/agent-blueprint";
import { ChatbotUnansweredAlert } from "./chatbot-unanswered-alert";

const bot = (agentProfile: AgentProfile | null) =>
  ({ id: "bot-1", agentProfile }) as unknown as ChatbotGetDetailResponseDto;

const renderAlert = (item: ChatbotGetDetailResponseDto) =>
  render(
    <MemoryRouter initialEntries={["/acme/chatbot/bot-1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/chatbot/:id"
          element={<ChatbotUnansweredAlert item={item} />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("ChatbotUnansweredAlert", () => {
  it("counts the questions left and opens the builder on this agent", () => {
    const profile = createProfile("beauty", "vi");
    const ids = buildQuestionGroups(profile).flatMap((g) =>
      g.questions.map((q) => q.id),
    );
    renderAlert(bot({ ...profile, answered: ids.slice(2) }));
    expect(
      screen.getByText("agentBuilder.ui.unanswered:2"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "agentBuilder.ui.answerMore" }),
    ).toHaveAttribute("href", "/acme/chatbot/create?chatbotId=bot-1");
  });

  it("shows nothing once every question is answered, or for an older agent", () => {
    const { container: older } = renderAlert(
      bot(createProfile("beauty", "vi")),
    );
    expect(older).toBeEmptyDOMElement();
    const { container: none } = renderAlert(bot(null));
    expect(none).toBeEmptyDOMElement();
  });
});
