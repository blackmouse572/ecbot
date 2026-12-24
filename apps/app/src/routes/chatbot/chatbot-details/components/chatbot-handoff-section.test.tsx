import { render, screen } from "@testing-library/react";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  initReactI18next: { type: "3rdParty", init: () => {} },
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/api/chatbot", () => ({
  useUpdateChatbot: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { ChatbotHandoffSection } from "./chatbot-handoff-section";

const item = {
  id: "bot-1",
  handoffKeywords: ["gặp nhân viên", "khiếu nại"],
  followupRules: "",
  abandonedIntentFollowup: true,
} as unknown as ChatbotGetDetailResponseDto;

describe("ChatbotHandoffSection", () => {
  it("lists the handoff keywords and marks empty rules as not set", () => {
    render(<ChatbotHandoffSection item={item} />, { wrapper: MemoryRouter });

    expect(screen.getByText("gặp nhân viên")).toBeInTheDocument();
    expect(screen.getByText("khiếu nại")).toBeInTheDocument();
    expect(
      screen.getByText("chatbot.details.messages.notSet"),
    ).toBeInTheDocument();
  });

  // The asked-price nudge is a switch on the card; the drawer keeps the
  // keywords and the follow-up rules.
  it("switches the asked-price nudge on the card and edits the rest in its drawer", () => {
    render(<ChatbotHandoffSection item={item} />, { wrapper: MemoryRouter });

    expect(
      screen.getByRole("switch", {
        name: "chatbot.create.abandonedIntentFollowup.label",
      }),
    ).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("link", { name: "actions.edit" })).toHaveAttribute(
      "href",
      "/edit/handoff",
    );
  });
});
