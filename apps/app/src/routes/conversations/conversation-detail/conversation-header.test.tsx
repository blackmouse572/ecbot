import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/components/platform-icon/platform-icon", () => ({
  PlatformIcon: () => null,
}));
vi.mock("@/hooks/api/conversations", () => ({
  useUpdateConversationBot: () => ({ mutate: vi.fn(), isPending: false }),
  useUpdateConversationStatus: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));
vi.mock("../components/status-pill", () => ({ StatusPill: () => null }));
vi.mock("../components/chatbot-badge", () => ({ ChatbotBadge: () => null }));

import { ConversationHeader } from "./conversation-header";

const conversation = {
  id: "c1",
  senderId: "s1",
  senderName: "Ngoc",
  status: "OPEN",
  botEnabled: true,
  account: { name: "Shop", type: "WEBSITE_WIDGET" },
  chatbot: { id: "b1" },
} as never;

describe("ConversationHeader", () => {
  it("has no back or customer buttons on desktop", () => {
    render(<ConversationHeader conversation={conversation} />);
    expect(
      screen.queryByRole("button", { name: "actions.back" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Ngoc/ }),
    ).not.toBeInTheDocument();
  });

  it("shows only the bot switch, with no actions menu", () => {
    render(
      <MemoryRouter initialEntries={["/shop/conversations"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/conversations"
            element={<ConversationHeader conversation={conversation} />}
          />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("switch")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("on small screens goes back to the list and opens the customer", async () => {
    const onBack = vi.fn();
    const onOpenCustomer = vi.fn();
    render(
      <ConversationHeader
        conversation={conversation}
        onBack={onBack}
        onOpenCustomer={onOpenCustomer}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "actions.back" }));
    expect(onBack).toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: /Ngoc/ }));
    expect(onOpenCustomer).toHaveBeenCalledTimes(1);

    // A button of its own too, at the end of the header (04c).
    await userEvent.click(
      screen.getByRole("button", {
        name: "conversations.customer.panel.open",
      }),
    );
    expect(onOpenCustomer).toHaveBeenCalledTimes(2);
  });
});
