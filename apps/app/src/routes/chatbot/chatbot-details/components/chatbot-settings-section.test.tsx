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
}));

import { ChatbotSettingsSection } from "./chatbot-settings-section";

const item = {
  id: "bot-1",
  typingIndicator: true,
  autoRead: true,
  guardrailEnabled: true,
  handoffKeywords: ["gặp chủ"],
  modelTextName: "deepseek/deepseek-v4.1-flash",
} as unknown as ChatbotGetDetailResponseDto;

describe("ChatbotSettingsSection", () => {
  // A read-only card reads as text; Edit changes it (DESIGN.md S9).
  it("shows each flag as On or Off, not as a switch", () => {
    render(<ChatbotSettingsSection item={{ ...item, autoRead: false }} />, {
      wrapper: MemoryRouter,
    });

    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.getAllByText("general.on")).toHaveLength(2);
    expect(screen.getByText("general.off")).toBeInTheDocument();
  });

  it("names the model instead of showing its id", () => {
    render(<ChatbotSettingsSection item={item} />, { wrapper: MemoryRouter });

    expect(screen.getByText("DeepSeek V4.1 Flash")).toBeInTheDocument();
    expect(
      screen.queryByText("deepseek/deepseek-v4.1-flash"),
    ).not.toBeInTheDocument();
  });

  it("edits the settings in their own drawer", () => {
    render(<ChatbotSettingsSection item={item} />, { wrapper: MemoryRouter });

    expect(screen.getByText("gặp chủ")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "actions.edit" })).toHaveAttribute(
      "href",
      "/edit/settings",
    );
  });
});
