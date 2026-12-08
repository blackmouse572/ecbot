import { render, screen } from "@testing-library/react";
import { TooltipProvider } from "@medusajs/ui";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChannelLimitAlert } from "./channel-limit-alert";
import { ConnectChannelButton } from "./connect-channel-button";

const channelQuota = vi.hoisted(() => ({
  value: { full: false, limit: null as number | null },
}));

vi.mock("@/hooks/api", () => ({
  useChannelQuota: () => channelQuota.value,
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "acme" }),
}));

const renderInRouter = (ui: React.ReactNode) =>
  render(
    <MemoryRouter>
      <TooltipProvider>{ui}</TooltipProvider>
    </MemoryRouter>,
  );

beforeEach(() => {
  channelQuota.value = { full: false, limit: null };
});

describe("ConnectChannelButton", () => {
  it("links to the connect page while the plan has room", () => {
    renderInRouter(<ConnectChannelButton />);

    expect(
      screen.getByRole("link", { name: "actions.connectChannel" }),
    ).toHaveAttribute("href", "/acme/accounts/create");
  });

  it("is disabled once the plan's channels are used up", () => {
    channelQuota.value = { full: true, limit: 2 };
    renderInRouter(<ConnectChannelButton variant="primary" to="create" />);

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "actions.connectChannel" }),
    ).toBeDisabled();
  });
});

describe("ChannelLimitAlert", () => {
  it("offers an upgrade that opens the plan page", () => {
    renderInRouter(<ChannelLimitAlert limit={2} />);

    expect(
      screen.getByText("accounts.create.platform.limitReached"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "accounts.create.platform.upgrade" }),
    ).toHaveAttribute("href", "/acme/settings/billing");
  });
});
