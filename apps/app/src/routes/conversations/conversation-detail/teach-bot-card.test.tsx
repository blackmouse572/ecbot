import "@/i18n";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  gaps: [] as { id: string; question: string }[],
  canManage: true,
  asked: [] as [string | undefined, { enabled?: boolean } | undefined][],
}));

vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      action === "manage" && subject === "KNOWLEDGE_BASE" && state.canManage,
  }),
}));
vi.mock("@/hooks/api/knowledge-gaps", () => ({
  useKnowledgeGaps: (
    conversation?: string,
    options?: { enabled?: boolean },
  ) => {
    state.asked.push([conversation, options]);
    return { data: options?.enabled === false ? undefined : state.gaps };
  },
}));

import { TeachBotCard } from "./teach-bot-card";

const renderCard = () =>
  render(
    <MemoryRouter initialEntries={["/ws/conversations/conv-1?conv_waiting=1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/conversations/:id"
          element={<TeachBotCard conversationId="conv-1" />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("TeachBotCard (Dạy bot)", () => {
  beforeEach(() => {
    state.gaps = [];
    state.canManage = true;
    state.asked = [];
  });

  it("shows nothing when the bot answered everything in this chat", () => {
    const { container } = renderCard();

    expect(container).toBeEmptyDOMElement();
    expect(state.asked.at(-1)?.[0]).toBe("conv-1");
  });

  it("quotes the question the bot couldn't answer and opens the answer form", () => {
    state.gaps = [
      { id: "g1", question: "Shop có xuất hóa đơn VAT không?" },
      { id: "g2", question: "Có giao ra Phú Quốc không?" },
    ];
    renderCard();

    expect(screen.getByText("The bot couldn't answer")).toBeTruthy();
    expect(screen.getByText("Shop có xuất hóa đơn VAT không?")).toBeTruthy();
    expect(screen.getByText("+1")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Teach the bot" })).toHaveAttribute(
      "href",
      "/ws/conversations/conv-1/knowledge-gaps?conv_waiting=1",
    );
  });

  it("stays hidden, and asks nothing, for a member who can't edit knowledge", () => {
    state.gaps = [{ id: "g1", question: "Shop có xuất hóa đơn VAT không?" }];
    state.canManage = false;
    const { container } = renderCard();

    expect(container).toBeEmptyDOMElement();
    expect(state.asked.at(-1)?.[1]).toEqual({ enabled: false });
  });
});
