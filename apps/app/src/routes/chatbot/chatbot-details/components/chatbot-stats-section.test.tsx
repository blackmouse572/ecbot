import { render, screen } from "@testing-library/react";
import "@/i18n";
import { describe, expect, it, vi } from "vitest";

const analytics = vi.hoisted(() => ({
  data: {} as { bot?: { byChatbot: unknown[]; byChatbotPrevious?: unknown[] } },
  isLoading: false,
}));

vi.mock("@/hooks/api/workspace-analytics", () => ({
  useWorkspaceAnalytics: () => analytics,
}));

import { ChatbotStatsSection } from "./chatbot-stats-section";

const row = (
  conversations: number,
  botResolvedRate: number,
  handoffRate: number,
  firstReplySeconds = 4,
) => ({
  id: "bot-1",
  conversations,
  botResolvedRate,
  handoffRate,
  firstReplySeconds,
});

/** The card a label heads, so each test reads one number at a time. */
const card = (label: string) =>
  screen.getByText(label).closest("[data-stat-card]") as HTMLElement;

describe("ChatbotStatsSection", () => {
  // Review on #916: a dash means "no data", so it must not flash while the
  // numbers load.
  it("shows no dash while the numbers load", () => {
    analytics.data = {};
    analytics.isLoading = true;
    render(<ChatbotStatsSection chatbotId="bot-1" />);
    analytics.isLoading = false;

    expect(screen.queryByText("-")).toBeNull();
  });

  it("counts conversations instead of giving rates", () => {
    analytics.data = {
      bot: {
        byChatbot: [row(19, 84.2, 15.8)],
        byChatbotPrevious: [row(15, 100, 0)],
      },
    };
    render(<ChatbotStatsSection chatbotId="bot-1" />);

    expect(card("Conversations (7 days)")).toHaveTextContent(
      "19conversations+4 vs last week",
    );
    expect(card("Answered without help")).toHaveTextContent(
      "16of 19Last week 15 of 15",
    );
    expect(card("Handed to your team")).toHaveTextContent(
      "3conversationsLast week 0",
    );
  });

  it("fills a bar with the share the agent answered alone", () => {
    analytics.data = { bot: { byChatbot: [row(19, 84.2, 15.8)] } };
    render(<ChatbotStatsSection chatbotId="bot-1" />);

    expect(screen.getByRole("meter")).toHaveAttribute("aria-valuenow", "16");
  });

  it("gives the first reply time in seconds, then minutes", () => {
    analytics.data = { bot: { byChatbot: [row(19, 84.2, 15.8, 4)] } };
    const { unmount } = render(<ChatbotStatsSection chatbotId="bot-1" />);
    expect(card("First reply")).toHaveTextContent("4seconds");
    unmount();

    analytics.data = { bot: { byChatbot: [row(19, 84.2, 15.8, 150)] } };
    render(<ChatbotStatsSection chatbotId="bot-1" />);
    expect(card("First reply")).toHaveTextContent("3min");
  });

  it("counts an agent with no conversations as zero", () => {
    analytics.data = { bot: { byChatbot: [] } };
    render(<ChatbotStatsSection chatbotId="bot-1" />);

    expect(card("Conversations (7 days)")).toHaveTextContent("0conversations");
    expect(card("Answered without help")).toHaveTextContent("0of 0");
    // No conversations, no reply to time.
    expect(card("First reply")).toHaveTextContent("-");
  });
});
