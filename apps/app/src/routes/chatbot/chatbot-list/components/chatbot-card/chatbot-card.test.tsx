import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/api", () => ({
  useDeleteChatbot: () => ({ mutateAsync: vi.fn() }),
  useToggleChatbotActivate: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/modules/sound", () => ({ useUISound: () => vi.fn() }));

import { ChatbotCard } from "./chatbot-card";

type Item = Parameters<typeof ChatbotCard>[0]["item"];

const item = (patch: Partial<Item> = {}): Item => ({
  id: "a",
  name: "Lumi bán hàng",
  status: "active",
  type: "restaurant",
  accounts: [],
  createdAt: "2026-12-18T03:00:00.000Z",
  updatedAt: "2026-12-22T03:00:00.000Z",
  ...patch,
});

const renderCard = (props: Partial<Parameters<typeof ChatbotCard>[0]> = {}) =>
  render(
    <MemoryRouter initialEntries={["/acme/chatbot"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/chatbot"
          element={
            <ChatbotCard
              item={item()}
              conversations={19}
              selecting={false}
              selected={false}
              onSelectedChange={() => {}}
              {...props}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe("ChatbotCard", () => {
  it("opens the agent page from its name", () => {
    renderCard();

    expect(screen.getByRole("link", { name: /Lumi bán hàng/ })).toHaveAttribute(
      "href",
      "/acme/chatbot/a",
    );
  });

  it("leads with the agent's conversations in the last 7 days", () => {
    renderCard({ conversations: 1284 });

    expect(screen.getByText("1,284")).toBeInTheDocument();
    expect(screen.getByText("conversations in 7 days")).toBeInTheDocument();
  });

  it("shows a dash only while the counts are unknown", () => {
    renderCard({ conversations: undefined });

    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("puts the on/off switch and the last edit in the footer", () => {
    renderCard();

    expect(screen.getByRole("switch", { name: "Active" })).toBeChecked();
    expect(screen.getByText("Updated Dec 22, 2026")).toBeInTheDocument();
  });

  it("falls back to the created date for an agent never edited", () => {
    renderCard({ item: item({ updatedAt: undefined as never }) });

    expect(screen.getByText("Created Dec 18, 2026")).toBeInTheDocument();
  });

  it("shows a checkbox only while picking several", () => {
    const onSelectedChange = vi.fn();
    const { unmount } = renderCard();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    unmount();

    renderCard({ selecting: true, onSelectedChange });
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Select Lumi bán hàng" }),
    );

    expect(onSelectedChange).toHaveBeenCalledWith(true);
  });
});
