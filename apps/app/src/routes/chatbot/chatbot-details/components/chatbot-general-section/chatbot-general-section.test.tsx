import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const mutate = vi.fn();
const phone = vi.hoisted(() => ({ on: false }));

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
vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => phone.on }));
vi.mock(
  "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-actions",
  () => ({
    ChatbotActions: ({ showEdit = true }: { showEdit?: boolean }) => (
      <span>{showEdit ? "menu with edit" : "menu"}</span>
    ),
  }),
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

  it("puts the Chat thử button beside Chỉnh sửa", () => {
    phone.on = false;
    render(
      <ChatbotGeneralSection item={item} chatButton={<button>chat</button>} />,
      { wrapper: MemoryRouter },
    );

    expect(screen.getByRole("button", { name: "chat" })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "actions.edit" }),
    ).toBeInTheDocument();
    expect(screen.getByText("menu")).toBeInTheDocument();
  });

  it("folds Chỉnh sửa into ⋯ on a phone", () => {
    phone.on = true;
    render(
      <ChatbotGeneralSection item={item} chatButton={<button>chat</button>} />,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByRole("link", { name: "actions.edit" })).toBeNull();
    expect(screen.getByText("menu with edit")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "chat" })).toBeInTheDocument();
  });
});
