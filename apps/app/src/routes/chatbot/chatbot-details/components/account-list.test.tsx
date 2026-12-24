import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import "@/i18n";
const screenSize = vi.hoisted(() => ({ phone: false }));
vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => screenSize.phone,
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "ws" }),
}));
vi.mock("@/hooks/api/chatbot", () => ({
  useUnlinkChatbotAccount: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("./account-link-drawer", () => ({
  AccountLinkDrawer: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div>link-drawer</div> : null,
}));

import { AccountList } from "./account-list";

describe("AccountList", () => {
  it("offers to connect a channel when the agent has none", () => {
    render(
      <MemoryRouter>
        <AccountList item={{ id: "bot-1" } as never} accounts={[]} />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: "Connect a channel" }),
    ).toHaveAttribute("href", "/ws/accounts/create");
  });

  it("lets the user link an already connected account when the agent has none", () => {
    render(
      <MemoryRouter>
        <AccountList item={{ id: "bot-1" } as never} accounts={[]} />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: /Connect an existing channel/,
      }),
    );

    expect(screen.getByText("link-drawer")).toBeInTheDocument();
  });

  const account = (patch: Record<string, unknown> = {}) =>
    ({
      id: "p1",
      type: "ZALO_PAGE",
      name: "Lumi Coffee OA",
      status: "ACTIVE",
      repliesPaused: false,
      sendFailingSince: null,
      ...patch,
    }) as never;

  it("shows each channel's real state, not a blanket Hoạt động", () => {
    render(
      <MemoryRouter>
        <AccountList
          item={{ id: "bot-1" } as never}
          accounts={[
            account({ id: "a" }),
            account({ id: "b", repliesPaused: true }),
          ]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByText("Paused")).toBeInTheDocument();
  });

  it("lets the owner reconnect a failing channel from its row", () => {
    render(
      <MemoryRouter>
        <AccountList
          item={{ id: "bot-1" } as never}
          accounts={[account({ sendFailingSince: "2026-12-22T13:30:00Z" })]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Failing")).toBeInTheDocument();
    expect(
      screen.getByText(/^Failing since .*, customers aren't getting replies$/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Reconnect",
      }),
    ).toHaveAttribute("href", "/ws/accounts/create?platform=ZALO_ACCOUNT");
  });

  // Review on #916: a phone has no hover, so the unlink button can't hide
  // until hover there.
  it("keeps the unlink button visible on a phone", () => {
    screenSize.phone = true;
    render(
      <MemoryRouter>
        <AccountList item={{ id: "bot-1" } as never} accounts={[account()]} />
      </MemoryRouter>,
    );
    screenSize.phone = false;

    expect(
      screen.getByRole("button", { name: "Unlink Account" }).className,
    ).not.toMatch(/opacity-0/);
  });
});
