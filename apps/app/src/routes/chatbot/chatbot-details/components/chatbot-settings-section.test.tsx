import { render, screen } from "@testing-library/react";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));

vi.mock("@/hooks/api/chatbot", () => ({
  useChatbotModels: () => ({
    models: [
      { id: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
    ],
  }),
  useUpdateChatbot: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { ChatbotSettingsSection } from "./chatbot-settings-section";

const item = {
  id: "bot-1",
  guardrailEnabled: false,
  modelTextName: "deepseek/deepseek-v4.1-flash",
} as unknown as ChatbotGetDetailResponseDto;

describe("ChatbotSettingsSection", () => {
  it("names the model instead of showing its id", () => {
    render(<ChatbotSettingsSection item={item} />, { wrapper: MemoryRouter });

    expect(screen.getByText("DeepSeek V4.1 Flash")).toBeInTheDocument();
    expect(
      screen.queryByText("deepseek/deepseek-v4.1-flash"),
    ).not.toBeInTheDocument();
  });

  // The safety filter turns on from the card; its options and the model are
  // edited in the drawer.
  it("switches the safety filter on the card and edits the model in its drawer", () => {
    render(<ChatbotSettingsSection item={item} />, { wrapper: MemoryRouter });

    expect(
      screen.getByRole("switch", { name: "chatbot.create.guardrailEnabled" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("link", { name: "actions.edit" })).toHaveAttribute(
      "href",
      "/edit/settings",
    );
  });
});
