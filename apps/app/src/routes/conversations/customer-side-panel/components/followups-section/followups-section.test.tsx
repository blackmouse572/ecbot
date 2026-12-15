import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FollowupsSection } from "./followups-section";

const confirm = vi.hoisted(() => vi.fn());
const cancel = vi.hoisted(() => vi.fn());
const followups = vi.hoisted(() => ({ list: [] as object[] }));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock("@medusajs/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@medusajs/ui")>()),
  usePrompt: () => confirm,
  toast,
}));

vi.mock("@/hooks/api/followups", () => ({
  useConversationFollowups: () => ({
    followups: followups.list,
    isPending: false,
    isError: false,
  }),
  useCancelFollowup: () => ({ mutateAsync: cancel, isPending: false }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

const followup = (overrides: object = {}) => ({
  followupId: "f-1",
  triggerMessageId: "m-1",
  reason: "set_menu_reminder",
  prompt: "Ask whether they picked a set menu for the party of 20",
  status: "SCHEDULED",
  scheduledAt: new Date(Date.now() + 30 * 60_000 + 10_000).toISOString(),
  firesInMinutes: 30,
  ...overrides,
});

describe("FollowupsSection", () => {
  beforeEach(() => {
    confirm.mockReset();
    cancel.mockReset();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  it("shows when the reminder goes out and what the bot will say, not its code", () => {
    followups.list = [followup()];
    render(<FollowupsSection conversationId="conv-1" />);

    expect(screen.getByText(/^(Today|Tomorrow), /)).toBeInTheDocument();
    expect(screen.getByText("in 30 minutes")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Ask whether they picked a set menu for the party of 20",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("set_menu_reminder")).not.toBeInTheDocument();
  });

  it("opens the message that set the reminder up", async () => {
    followups.list = [followup()];
    const onViewMessage = vi.fn();
    render(
      <FollowupsSection
        conversationId="conv-1"
        onViewMessage={onViewMessage}
      />,
    );

    await userEvent.click(
      screen.getByRole("button", {
        name: "conversations.customer.panel.followups.viewMessage",
      }),
    );

    expect(onViewMessage).toHaveBeenCalledWith("m-1");
  });

  it("cancels only after the operator confirms", async () => {
    followups.list = [followup()];
    render(<FollowupsSection conversationId="conv-1" />);
    const cancelButton = screen.getByRole("button", {
      name: "conversations.customer.panel.followups.cancel",
    });

    confirm.mockResolvedValueOnce(false);
    await userEvent.click(cancelButton);
    expect(cancel).not.toHaveBeenCalled();

    confirm.mockResolvedValueOnce(true);
    await userEvent.click(cancelButton);
    expect(cancel).toHaveBeenCalledWith("f-1");
  });

  it("still says a cancel failed after the row has left the list", async () => {
    followups.list = [followup()];
    let reject: (error: Error) => void = () => {};
    cancel.mockReturnValueOnce(
      new Promise((_resolve, fail) => {
        reject = fail;
      }),
    );
    confirm.mockResolvedValueOnce(true);
    const { unmount } = render(<FollowupsSection conversationId="conv-1" />);

    await userEvent.click(
      screen.getByRole("button", {
        name: "conversations.customer.panel.followups.cancel",
      }),
    );
    // The optimistic removal unmounts the row before the server answers.
    unmount();
    reject(new Error("500"));
    await vi.waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("followups.list.cancel.error"),
    );
  });

  it("brings the reminder the operator asked for into view and marks it", () => {
    followups.list = [
      followup(),
      followup({ followupId: "f-2", triggerMessageId: "m-2" }),
    ];
    render(
      <FollowupsSection
        conversationId="conv-1"
        highlight={{ followupId: "f-2", at: Date.now() }}
      />,
    );

    // The card inside each list item carries the highlight.
    const cards = screen
      .getAllByRole("listitem")
      .map((item) => item.firstElementChild as HTMLElement);
    expect(cards[0]).not.toHaveAttribute("data-highlighted");
    expect(cards[1]).toHaveAttribute("data-highlighted", "true");
    expect(cards[1].scrollIntoView).toHaveBeenCalled();
  });
});
