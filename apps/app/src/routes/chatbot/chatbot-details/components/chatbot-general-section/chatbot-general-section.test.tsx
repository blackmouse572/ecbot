import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const mutate = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "vi" },
  }),
  initReactI18next: { type: "3rdParty", init: () => {} },
}));
vi.mock("@/hooks/api", () => ({
  useToggleChatbotActivate: () => ({ mutate, isPending: false }),
}));
vi.mock("@/modules/sound", () => ({ useUISound: () => vi.fn() }));
vi.mock(
  "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-actions",
  () => ({ ChatbotActions: () => null }),
);

import { ChatbotGeneralSection } from "./chatbot-general-section";

const item = {
  id: "bot-1",
  name: "Moc",
  status: "active",
  accounts: [],
} as unknown as ChatbotGetDetailResponseDto;

describe("ChatbotGeneralSection", () => {
  it("labels the on switch and turns the agent off from it", async () => {
    render(<ChatbotGeneralSection item={item} />, { wrapper: MemoryRouter });

    await userEvent.setup().click(
      screen.getByRole("switch", {
        name: "chatbot.list.columns.statusOptions.active",
      }),
    );

    expect(mutate).toHaveBeenCalledWith(
      { id: "bot-1", active: false },
      expect.anything(),
    );
  });

  // The label was static, so a turned-off agent read "Đang hoạt động".
  it("says the agent is off when its switch is off", () => {
    render(<ChatbotGeneralSection item={{ ...item, status: "inactive" }} />, {
      wrapper: MemoryRouter,
    });

    expect(
      screen.getByRole("switch", {
        name: "chatbot.list.columns.statusOptions.inactive",
      }),
    ).not.toBeChecked();
    expect(
      screen.queryByText("chatbot.list.columns.statusOptions.active"),
    ).toBeNull();
  });
});
