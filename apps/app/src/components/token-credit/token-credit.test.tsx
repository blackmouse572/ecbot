import "@/i18n";
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NotificationItem } from "@/hooks/api/notifications";

const me = vi.hoisted(() => ({
  user: { id: "u1", createdAt: "2026-01-01T00:00:00.000Z" },
}));
const inbox = vi.hoisted(() => ({
  unread: [] as unknown[],
  markAsRead: vi.fn(),
  query: undefined as unknown,
}));

// NumberFlow needs a real browser's custom elements.
vi.mock("@number-flow/react", () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
}));
vi.mock("@/hooks/api/users", () => ({ useMe: () => ({ user: me.user }) }));
vi.mock("@/hooks/api/workspace", () => ({
  useResolvedWorkspaceSlug: () => ({ slug: "kunmart", isLoading: false }),
}));
vi.mock("@/hooks/api/notifications", () => ({
  useUnreadNotifications: (query: unknown) => {
    inbox.query = query;
    return { notifications: inbox.unread };
  },
  useMarkNotificationAsRead: () => ({ mutate: inbox.markAsRead }),
}));

import { ChangelogMoment } from "@/components/changelog/changelog-moment";
import i18n from "@/i18n";
import { isTokenCreditNote } from "./is-token-credit-note";
import { tokenCreditText } from "./token-credit-text";
import { TokenCreditDialog } from "./token-credit-dialog";
import { usePendingTokenCredit } from "./use-pending-token-credit";

const credit = (id: string, note: unknown = "Bù **2 ngày** lỗi.") =>
  ({
    id,
    title: "Tokens added",
    message: "…",
    status: "unread",
    metadata: {
      actionUrl: "/kunmart/settings/usage",
      data: { kind: "TOKEN_CREDITED", amount: 5_000_000, note },
    },
  }) as unknown as NotificationItem;

describe("token credit note", () => {
  beforeEach(() => {
    localStorage.clear();
    inbox.unread = [];
    inbox.markAsRead.mockReset();
    me.user = { id: "u1", createdAt: "2026-01-01T00:00:00.000Z" };
  });

  it("knows a top-up that came with a note", () => {
    expect(isTokenCreditNote(credit("n1"))).toBe(true);
    expect(isTokenCreditNote(credit("n1", ""))).toBe(false);
    expect(isTokenCreditNote(credit("n1", null))).toBe(false);
    const other = credit("n1");
    other.metadata!.data!.kind = "SUBSCRIPTION_PLAN_CHANGED";
    expect(isTokenCreditNote(other)).toBe(false);
  });

  it("writes the bell text in the reader's language, digits grouped", () => {
    const vi = tokenCreditText(credit("n1"), i18n.getFixedT("vi"), "vi");
    expect(vi?.title).toBe("Đã cộng token");
    expect(vi?.message).toContain("5.000.000");
    expect(vi?.message).not.toContain("5000000");
    const en = tokenCreditText(credit("n1", ""), i18n.getFixedT("en"), "en");
    expect(en?.message).toBe("5,000,000 tokens were added.");
    const other = credit("n1");
    other.metadata!.data!.kind = "OTHER";
    expect(tokenCreditText(other, i18n.getFixedT("en"), "en")).toBeNull();
  });

  it("marks the amount with a green dither", () => {
    render(
      <MemoryRouter>
        <TokenCreditDialog notification={credit("n1")} onClose={() => {}} />
      </MemoryRouter>,
    );
    const dither = document.querySelector(".text-ui-tag-green-icon");
    expect(dither?.getAttribute("aria-hidden")).toBe("true");
  });

  it("shows the note as safe rich text, links in a new tab", async () => {
    const onClose = vi.fn();
    render(
      <TokenCreditDialog
        notification={credit(
          "n1",
          "Bù **2 ngày** lỗi.\n\n- Xem [hướng dẫn](https://ecbot.dev/docs)\n\n![x](https://evil.test/x.png)<script>alert(1)</script>",
        )}
        onClose={onClose}
      />,
      { wrapper: MemoryRouter },
    );

    const dialog = screen.getByRole("dialog", { name: "Tokens added" });
    expect(dialog.querySelector("strong")).toHaveTextContent("2 ngày");
    expect(screen.getByRole("link", { name: "hướng dẫn" })).toHaveAttribute(
      "target",
      "_blank",
    );
    expect(dialog.querySelector("img, script")).toBeNull();
    expect(screen.getByRole("link", { name: "View usage" })).toHaveAttribute(
      "href",
      "/kunmart/settings/usage",
    );

    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("shows the oldest unread note first and marks it read on close", () => {
    inbox.unread = [credit("new"), credit("plain", ""), credit("old")];
    const { result } = renderHook(() => usePendingTokenCredit());
    expect(result.current.credit?.id).toBe("old");
    // Handoffs stay unread, so look past the default page of 20.
    expect(inbox.query).toEqual({ perPage: 100 });

    act(() => result.current.close());
    expect(inbox.markAsRead).toHaveBeenCalledWith("old");
    expect(result.current.credit?.id).toBe("new");
  });

  it("stacks over What's new, which steps back until the note closes", async () => {
    const next = <p>next popup</p>;
    render(
      <ChangelogMoment
        next={next}
        stacked={
          <TokenCreditDialog notification={credit("n1")} onClose={() => {}} />
        }
      />,
      { wrapper: MemoryRouter },
    );

    // Behind the note, so hidden from assistive tech until it closes.
    const whatsNew = screen
      .getByRole("heading", { name: "What's new", hidden: true })
      .closest('[role="dialog"]');
    expect(screen.getByRole("dialog", { name: "Tokens added" })).toBeVisible();
    expect(whatsNew).toHaveClass("scale-[0.94]");
    expect(screen.queryByText("next popup")).not.toBeInTheDocument();
  });

  it("brings What's new forward again once the note closes", async () => {
    const Stacked = () => {
      const [open, setOpen] = useState(true);
      return (
        <ChangelogMoment
          stacked={
            open && (
              <TokenCreditDialog
                notification={credit("n1")}
                onClose={() => setOpen(false)}
              />
            )
          }
        />
      );
    };
    render(<Stacked />, { wrapper: MemoryRouter });

    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    const whatsNew = screen.getByRole("dialog", { name: "What's new" });
    expect(whatsNew).not.toHaveClass("scale-[0.94]");
  });

  it("opens alone when nothing is new, and holds the next popup back", () => {
    me.user = { id: "u1", createdAt: "2999-01-01T00:00:00.000Z" };
    render(
      <ChangelogMoment
        next={<p>next popup</p>}
        stacked={
          <TokenCreditDialog notification={credit("n1")} onClose={() => {}} />
        }
      />,
      { wrapper: MemoryRouter },
    );

    expect(screen.queryByRole("dialog", { name: "What's new" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Tokens added" })).toBeVisible();
    expect(screen.queryByText("next popup")).not.toBeInTheDocument();
  });
});
