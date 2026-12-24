import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({ on: false }));
const list = vi.hoisted(() => ({ isError: false }));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => phone.on }));

vi.mock("@/hooks/api/skills", () => ({
  useChatbotSkills: () => ({
    chatbotSkills: list.isError
      ? []
      : [
          {
            id: "s-1",
            name: "Nhận đặt bánh kem",
            description: "Hỏi cỡ bánh rồi ghi đơn",
            enabled: true,
          },
        ],
    isLoading: false,
    isError: list.isError,
  }),
  useToggleSkillOnChatbot: () => ({ toggleSkillOnChatbot: vi.fn() }),
  useDetachSkillFromChatbot: () => ({ detachSkillFromChatbot: vi.fn() }),
}));

vi.mock("./chatbot-skill-add-drawer", () => ({
  ChatbotSkillAddDrawer: () => null,
}));

import { ChatbotSkillsTab } from "./chatbot-skills-tab";

const renderTab = () =>
  render(
    <MemoryRouter>
      <ChatbotSkillsTab chatbotId="bot-1" workspace="ws" />
    </MemoryRouter>,
  );

describe("ChatbotSkillsTab", () => {
  beforeEach(() => {
    phone.on = false;
    list.isError = false;
  });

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

  it("shows no count when the skills couldn't load", () => {
    list.isError = true;
    renderTab();

    expect(screen.getByRole("heading", { level: 2 })).not.toHaveTextContent(
      "0",
    );
  });

  it("folds Remove into ⋯ on a phone and keeps the switch", () => {
    phone.on = true;
    renderTab();

    expect(screen.queryByRole("button", { name: "actions.unlink" })).toBeNull();
    expect(
      screen.getByRole("switch", { name: "Nhận đặt bánh kem" }),
    ).toBeInTheDocument();
  });
});
