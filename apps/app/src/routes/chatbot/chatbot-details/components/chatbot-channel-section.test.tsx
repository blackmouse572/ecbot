import { render, screen } from "@testing-library/react";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/api/chatbot", () => ({
  useUpdateChatbot: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { ChatbotChannelSection } from "./chatbot-channel-section";

describe("ChatbotChannelSection", () => {
  // Two switches that apply at once, so the card has no Edit button.
  it("shows the typing and read switches with no drawer", () => {
    render(
      <ChatbotChannelSection
        item={
          {
            id: "bot-1",
            typingIndicator: true,
            autoRead: false,
          } as unknown as ChatbotGetDetailResponseDto
        }
      />,
    );

    expect(
      screen.getByRole("switch", {
        name: "chatbot.create.typingIndicator.label",
      }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("switch", { name: "chatbot.create.autoRead.label" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
