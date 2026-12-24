import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/api/skills", () => ({
  useChatbotSkills: () => ({
    chatbotSkills: [
      {
        id: "s-1",
        name: "Nhận đặt bánh kem",
        description: "Hỏi cỡ bánh rồi ghi đơn",
        enabled: true,
      },
    ],
    isLoading: false,
    isError: false,
  }),
  useToggleSkillOnChatbot: () => ({ toggleSkillOnChatbot: vi.fn() }),
  useDetachSkillFromChatbot: () => ({ detachSkillFromChatbot: vi.fn() }),
}));

vi.mock("./chatbot-skill-add-drawer", () => ({
  ChatbotSkillAddDrawer: () => null,
}));

import { ChatbotSkillsTab } from "./chatbot-skills-tab";

describe("ChatbotSkillsTab", () => {
  it("titles the card Quy trình with its count and names each switch", () => {
    render(
      <MemoryRouter>
        <ChatbotSkillsTab chatbotId="bot-1" workspace="ws" />
      </MemoryRouter>,
    );

    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading).toHaveTextContent("skills.title");
    expect(heading).toHaveTextContent("1");
    expect(
      screen.getByRole("switch", { name: "Nhận đặt bánh kem" }),
    ).toHaveAttribute("aria-checked", "true");
  });
});
