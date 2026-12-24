import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/api", () => ({
  useUnLinkAccount: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock(
  "@/routes/accounts/accounts-details/components/account-chatbot-section/agent-link-drawer",
  () => ({
    AgentLinkDrawer: ({ isOpen }: { isOpen: boolean }) =>
      isOpen ? <p>agent drawer</p> : null,
  }),
);

import { AccountCard } from "./account-card";

type Item = Parameters<typeof AccountCard>[0]["item"];

const agent = {
  id: "bot-1",
  name: "Lumi bán hàng",
  type: "restaurant",
} as unknown as NonNullable<Item["chatbot"]>;

const item = (patch: Partial<Item> = {}): Item =>
  ({
    id: "acc-1",
    slug: "acc-1",
    name: "Lumi Coffee OA",
    type: "ZALO_OA",
    status: "ACTIVE",
    link: "https://zalo.me/lumi",
    sendFailingSince: null,
    repliesPaused: false,
    chatbot: agent,
    historyImport: null,
    ...patch,
  }) as Item;

const renderCard = (props: Partial<Parameters<typeof AccountCard>[0]> = {}) =>
  render(
    <MemoryRouter initialEntries={["/acme/accounts"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/accounts"
          element={
            <AccountCard
              item={item()}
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

const dither = (container: HTMLElement) =>
  container.querySelector('[aria-hidden="true"].-z-10');

describe("AccountCard", () => {
  it("opens the channel page from its name and says the platform", () => {
    renderCard();

    expect(
      screen.getByRole("link", { name: /Lumi Coffee OA/ }),
    ).toHaveAttribute("href", "/acme/accounts/acc-1");
    expect(screen.getByText("Zalo")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("puts the agent that answers in the footer, linked to its page", () => {
    const { container } = renderCard();

    expect(screen.getByRole("link", { name: /Lumi bán hàng/ })).toHaveAttribute(
      "href",
      "/acme/chatbot/bot-1",
    );
    expect(dither(container)).toBeNull();
  });

  it("shows a failing channel's time, what customers see and the fix, over an orange dither", () => {
    const { container } = renderCard({
      item: item({ sendFailingSince: "2026-12-22T13:30:00.000Z" }),
    });

    expect(screen.getByText("Failing")).toBeInTheDocument();
    expect(screen.getByText(/^since /)).toBeInTheDocument();
    expect(
      screen.getByText("Customers aren't getting replies."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Reconnect" })).toHaveAttribute(
      "href",
      expect.stringContaining("/acme/accounts/create?platform="),
    );
    expect(dither(container)).toHaveClass("text-ui-tag-orange-icon");
  });

  it("sends a failing API channel to its callback URL, and offers a widget nothing", () => {
    const { unmount } = renderCard({
      item: item({
        type: "API_CHANNEL",
        sendFailingSince: "2026-12-22T13:30:00.000Z",
      }),
    });
    expect(
      screen.getByRole("link", { name: "Edit callback URL" }),
    ).toHaveAttribute("href", "/acme/accounts/acc-1/callback-url/edit");
    unmount();

    renderCard({
      item: item({
        type: "WEBSITE_WIDGET",
        sendFailingSince: "2026-12-22T13:30:00.000Z",
      }),
    });
    expect(screen.queryByRole("link", { name: "Reconnect" })).toBeNull();
  });

  it("offers Choose an agent in place of the agent, over a blue dither", () => {
    const { container } = renderCard({ item: item({ chatbot: null }) });

    expect(
      screen.getByText("No agent is answering customers yet."),
    ).toBeInTheDocument();
    expect(dither(container)).toHaveClass("text-ui-fg-interactive");

    fireEvent.click(screen.getByRole("button", { name: "Choose an agent" }));
    expect(screen.getByText("agent drawer")).toBeInTheDocument();
  });

  it("shows a checkbox only while picking several", () => {
    const { unmount } = renderCard();
    expect(screen.queryByRole("checkbox")).toBeNull();
    unmount();

    const onSelectedChange = vi.fn();
    renderCard({ selecting: true, onSelectedChange });
    fireEvent.click(
      screen.getByRole("checkbox", { name: "Select Lumi Coffee OA" }),
    );
    expect(onSelectedChange).toHaveBeenCalledWith(true);
  });
});
