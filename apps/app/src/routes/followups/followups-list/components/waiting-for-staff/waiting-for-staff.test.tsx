import "@/i18n";
import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

type WaitingState = {
  conversations: unknown[];
  count: number;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  isFetchingNextPage: boolean;
};

const waiting = vi.hoisted((): { value: WaitingState } => ({
  value: {
    conversations: [],
    count: 0,
    hasNextPage: false,
    fetchNextPage: () => undefined,
    isFetchingNextPage: false,
  },
}));

vi.mock("@/hooks/api/conversations", () => ({
  useWaitingForStaffConversations: () => waiting.value,
}));

import { WaitingForStaff } from "./waiting-for-staff";

const handedOff = {
  id: "conv-1",
  senderId: "sender-1",
  senderName: "Chi Lan",
  account: { id: "acc-1", name: "Zalo OA", type: "ZALO" },
  status: "OPEN",
  botEnabled: false,
  handoffAt: "2026-11-28T15:38:26Z",
  handoffReason: "keyword_trigger",
  lastMessageAt: "2026-11-28T15:38:26Z",
  updatedAt: "2026-11-28T15:38:26Z",
  chatbot: { id: "cb-1", name: "Moc" },
  unreadCount: 1,
};

const renderSection = () =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={["/lumi/followups"]}>
        <Routes>
          <Route
            path=":workspaceSlug/followups"
            element={<WaitingForStaff />}
          />
          <Route
            path=":workspaceSlug/conversations/:id"
            element={<div>conversation-opened</div>}
          />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>,
  );

describe("WaitingForStaff", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    waiting.value = {
      conversations: [handedOff],
      count: 1,
      hasNextPage: false,
      fetchNextPage: () => undefined,
      isFetchingNextPage: false,
    };
  });

  it("lists a handed-off conversation and opens it when clicked", async () => {
    renderSection();

    expect(screen.getByText("Waiting for staff")).toBeInTheDocument();
    expect(
      screen.getByText("1 customer is waiting for a reply"),
    ).toBeInTheDocument();
    expect(screen.getByText("Customer asked for staff")).toBeInTheDocument();

    await userEvent.click(screen.getByText("Chi Lan"));

    expect(screen.getByText("conversation-opened")).toBeInTheDocument();
  });

  it("renders nothing when no conversation is waiting", () => {
    waiting.value = {
      conversations: [],
      count: 0,
      hasNextPage: false,
      fetchNextPage: () => undefined,
      isFetchingNextPage: false,
    };

    renderSection();

    expect(screen.queryByText("Waiting for staff")).not.toBeInTheDocument();
  });

  it("loads the next page when more conversations are waiting", async () => {
    const fetchNextPage = vi.fn();
    waiting.value = {
      conversations: [handedOff],
      count: 3,
      hasNextPage: true,
      fetchNextPage,
      isFetchingNextPage: false,
    };

    renderSection();
    await userEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(fetchNextPage).toHaveBeenCalledTimes(1);
  });
});
