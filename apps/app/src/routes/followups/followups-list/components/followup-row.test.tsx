import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FollowupListResponseDto } from "@/hooks/api/followups";

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/followups", () => ({
  useCancelFollowup: () => ({ mutateAsync: vi.fn() }),
}));

import { FollowupRow } from "./followup-row";

const item = {
  followupId: "f1",
  chatbot: { id: "c1", name: "Lumi", avatar: null },
  conversationId: "conv1",
  senderName: "Dương Hải Yến",
  senderAvatar: null,
  channel: "ZALO_PAGE",
  triggerMessageId: null,
  reason: "Hỏi khách địa chỉ giao",
  prompt: "",
  status: "SKIPPED",
  scheduledAt: "2026-12-07T19:06:00",
  firedAt: "2026-12-07T19:06:00",
  outcomeReason: "customer_replied",
  firesInMinutes: 0,
} as unknown as FollowupListResponseDto;

const renderRow = () =>
  render(
    <TooltipProvider>
      <MemoryRouter>
        <ul>
          <FollowupRow item={item} upcoming={false} />
        </ul>
      </MemoryRouter>
    </TooltipProvider>,
  );

describe("FollowupRow", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("keeps the status on one line and the outcome readable in full", () => {
    renderRow();

    const badge = screen.getByText("Đã bỏ qua");
    expect(badge.closest("[data-status]")).toHaveClass(
      "shrink-0",
      "whitespace-nowrap",
    );

    const outcome = screen.getByTestId("followup-outcome");
    expect(outcome).toHaveAttribute("title", outcome.textContent);
  });
});
