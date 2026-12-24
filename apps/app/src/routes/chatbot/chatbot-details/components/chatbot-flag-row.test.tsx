import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mutate = vi.fn();
const update = {
  mutate,
  isPending: false,
  variables: undefined as
    { id: string; body: Record<string, unknown> } | undefined,
};

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@/hooks/api/chatbot", () => ({
  useUpdateChatbot: () => update,
}));

import { ChatbotFlagRow } from "./chatbot-flag-row";

const item = {
  id: "bot-1",
  typingIndicator: true,
} as unknown as ChatbotGetDetailResponseDto;

describe("ChatbotFlagRow", () => {
  beforeEach(() => {
    mutate.mockReset();
    update.isPending = false;
    update.variables = undefined;
  });

  // DESIGN.md: a switch is for a setting that applies at once, so flipping
  // it saves that one field with no drawer and no Save button.
  it("saves only its own field as soon as it is flipped", async () => {
    const user = userEvent.setup();
    render(
      <ChatbotFlagRow
        item={item}
        field="typingIndicator"
        title="Show typing"
        hint="Customers see typing"
      />,
    );

    expect(screen.getByText("Customers see typing")).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: "Show typing" }));

    expect(mutate).toHaveBeenCalledWith(
      { id: "bot-1", body: { typingIndicator: false } },
      expect.anything(),
    );
  });

  it("shows the new value while it saves", () => {
    update.isPending = true;
    update.variables = { id: "bot-1", body: { typingIndicator: false } };
    render(
      <ChatbotFlagRow
        item={item}
        field="typingIndicator"
        title="Show typing"
      />,
    );

    expect(screen.getByRole("switch", { name: "Show typing" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });
});
