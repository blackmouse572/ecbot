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
  senderId: "zalo-123",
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

const renderRow = (row: FollowupListResponseDto = item, showAgent = false) =>
  render(
    <TooltipProvider>
      <MemoryRouter>
        <ul>
          <FollowupRow item={row} upcoming={false} showAgent={showAgent} />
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

  it("says Gửi lỗi with the platform's error in red over a red dither", () => {
    const { container } = renderRow({
      ...item,
      status: "FAILED",
      outcomeReason: "(#10) This message is sent outside of allowed window.",
    });

    expect(screen.getByText("Gửi lỗi")).toBeInTheDocument();
    expect(screen.getByTestId("followup-outcome")).toHaveClass(
      "text-ui-fg-error",
    );
    expect(container.querySelector('[aria-hidden="true"].-z-10')).not.toBe(
      null,
    );
  });

  it("keeps a skipped reminder's reason quiet, with no dither", () => {
    const { container } = renderRow();

    expect(screen.getByTestId("followup-outcome")).toHaveClass(
      "text-ui-fg-muted",
    );
    expect(container.querySelector('[aria-hidden="true"].-z-10')).toBe(null);
  });

  it("names the agent that sends it when asked to", () => {
    renderRow(item, true);
    expect(screen.getByText("Lumi")).toBeInTheDocument();
  });

  // #673: the slug is a matcher for the bot, not language for people.
  it("says what the bot will do, with the slug kept in the tooltip", () => {
    renderRow({
      ...item,
      reason: "set_menu_reminder",
      prompt: "Hỏi khách đã chọn set menu chưa",
    });

    const label = screen.getByText("Hỏi khách đã chọn set menu chưa");
    expect(label).toHaveAttribute("title", "set_menu_reminder");
    expect(screen.queryByText("set_menu_reminder")).toBeNull();
  });

  it("names a nameless customer the way the inbox does", () => {
    renderRow({
      ...item,
      senderName: null,
      senderId: "qa-followup-1129-001",
      channel: "API_CHANNEL",
    } as FollowupListResponseDto);

    expect(screen.getByText("qa-followup-1129-001")).toBeInTheDocument();
  });

  it("names a nameless website visitor by a short tag, not their id", () => {
    renderRow({
      ...item,
      senderName: null,
      senderId: "ab12cd34-0000-0000-0000-000000000000",
      channel: "WEBSITE_WIDGET",
    } as FollowupListResponseDto);

    expect(screen.getByText("Khách website #AB12")).toBeInTheDocument();
  });
});
