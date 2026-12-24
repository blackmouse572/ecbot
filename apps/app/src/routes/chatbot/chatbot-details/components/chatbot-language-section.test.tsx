import { render, screen } from "@testing-library/react";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

import { ChatbotLanguageSection } from "./chatbot-language-section";

describe("ChatbotLanguageSection", () => {
  // An empty field reads "Not set" like the other cards, not a dash.
  it("says the fallback language is not set", () => {
    render(
      <ChatbotLanguageSection
        item={
          {
            id: "bot-1",
            primaryLanguage: "vi",
            deferedLanguage: null,
          } as unknown as ChatbotGetDetailResponseDto
        }
      />,
      { wrapper: MemoryRouter },
    );

    expect(
      screen.getByText("chatbot.details.messages.notSet"),
    ).toBeInTheDocument();
  });
});
