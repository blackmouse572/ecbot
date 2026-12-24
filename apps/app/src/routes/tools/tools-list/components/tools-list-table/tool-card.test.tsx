import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const retry = vi.fn();
vi.mock("@/routes/tools/hooks/use-retry-tool-auth", () => ({
  useRetryToolAuth: () => ({ retry, isPending: false }),
}));
vi.mock("@/hooks/api/tools", () => ({
  useToolLogo: () => ({ logo: undefined, isLoading: false }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "acme" }),
}));

import { ToolCard } from "./tool-card";

type Tool = Parameters<typeof ToolCard>[0]["tool"];

const tool = (patch: Partial<Tool> = {}): Tool =>
  ({
    id: "tool-1",
    kind: "MCP",
    name: "Google Calendar",
    displayName: "Google Calendar",
    status: "ACTIVE",
    mcpProvider: "COMPOSIO",
    chatbotCount: 2,
    ...patch,
  }) as unknown as Tool;

const renderCard = (value: Tool) =>
  render(
    <MemoryRouter>
      <ToolCard tool={value} />
    </MemoryRouter>,
  );

describe("ToolCard", () => {
  it("shows the name, where it comes from and how many agents use it", () => {
    renderCard(tool());

    expect(screen.getByText("Google Calendar")).toBeInTheDocument();
    expect(screen.getByText("Ready-made")).toBeInTheDocument();
    expect(screen.getByText("Used by 2 agents")).toBeInTheDocument();
  });

  it("names the host of a tool set up by hand", () => {
    renderCard(
      tool({
        kind: "HTTP",
        mcpProvider: undefined,
        httpUrl: "https://public.kiotapi.com/orders",
        chatbotCount: 0,
      }),
    );

    expect(
      screen.getByText("Set up yourself · public.kiotapi.com"),
    ).toBeInTheDocument();
    expect(screen.getByText("Not used yet")).toBeInTheDocument();
  });

  it("offers Sign in again over an orange dither when the tool needs it", () => {
    const { container } = renderCard(tool({ status: "NEEDS_REAUTH" }));

    expect(screen.getByText("Needs Reauth")).toBeInTheDocument();
    // The state takes the top right, so the agent count moves down a line.
    expect(
      screen.getByText("Ready-made · Used by 2 agents"),
    ).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"].-z-10')).not.toBe(
      null,
    );

    const button = screen.getByRole("button", { name: /Sign in again/ });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(button, click);

    // The card is a link to the tool; the button only signs in.
    expect(click.defaultPrevented).toBe(true);
    expect(retry).toHaveBeenCalledWith("tool-1");
  });

  // Review on #924: the list wrapped the whole card in a link, so the
  // button sat inside it. The card now brings its own link, on the name.
  it("opens the tool from its name and keeps Sign in again out of the link", () => {
    renderCard(tool({ status: "NEEDS_REAUTH" }));

    expect(
      screen.getByRole("link", { name: "Google Calendar" }),
    ).toHaveAttribute("href", "/tool-1");
    expect(
      screen.getByRole("button", { name: /Sign in again/ }).closest("a"),
    ).toBeNull();
  });
});
