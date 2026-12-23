import "@/i18n";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountApiChannelSection } from "./account-api-channel-section";

const state = vi.hoisted(() => ({
  canUpdate: true,
  chatbot: undefined as { id: string } | undefined,
  rotate: vi.fn(),
  prompt: vi.fn(),
}));

vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "shop" }),
}));
vi.mock("@/hooks/api", () => ({
  useAccountChatbot: () => ({
    chatbot: state.chatbot,
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/api/accounts", () => ({
  useRotateApiChannelSecret: () => ({ mutateAsync: state.rotate }),
}));
vi.mock("@repo/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@repo/auth")>()),
  useAbility: () => ({ can: () => state.canUpdate }),
}));
vi.mock("@medusajs/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@medusajs/ui")>()),
  usePrompt: () => state.prompt,
}));
vi.mock("../account-chatbot-section/agent-link-drawer", () => ({
  AgentLinkDrawer: ({ isOpen }: { isOpen: boolean }) => (
    <div>{isOpen ? "agent-link-drawer" : "agent-link-drawer-closed"}</div>
  ),
}));

const renderSection = () =>
  render(
    <AccountApiChannelSection
      item={
        {
          id: "acc-1",
          type: "API_CHANNEL",
          accountKey: "ak-1",
          callbackUrl: "https://partner.example.com/replies",
        } as never
      }
    />,
  );

const command = () =>
  document.querySelector('pre[data-language="shell"]')?.textContent ?? "";

describe("AccountApiChannelSection", () => {
  beforeEach(() => {
    state.canUpdate = true;
    state.chatbot = undefined;
    state.prompt.mockReset().mockResolvedValue(true);
    state.rotate.mockReset().mockResolvedValue({
      id: "acc-1",
      accountKey: "ak-1",
      signingSecret: "new-secret",
      callbackUrl: "https://partner.example.com/replies",
    });
  });

  it("shows the endpoint and account key a partner needs", () => {
    renderSection();

    expect(
      screen.getByDisplayValue(/\/api\/v1\/client\/channels\/api\/messages$/),
    ).toBeVisible();
    expect(screen.getByDisplayValue("ak-1")).toBeVisible();
  });

  it("keeps a test command, with a placeholder for the secret", () => {
    renderSection();

    expect(command()).toContain('Bearer <SECRET>"');
    expect(command()).toContain('"accountKey": "ak-1"');
    // Once in the sentence saying to replace it, once in the command.
    const marks = screen.getAllByText("<SECRET>");
    expect(marks.map((el) => el.tagName)).toEqual(["MARK", "MARK"]);
  });

  it("offers to link an agent only while none answers", async () => {
    const { unmount } = renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Link an agent" }),
    );
    expect(screen.getByText("agent-link-drawer")).toBeVisible();
    unmount();

    state.chatbot = { id: "bot-1" };
    renderSection();
    expect(screen.queryByText("Link an agent")).not.toBeInTheDocument();
    // Mounted, even closed, the drawer would load the agent list for nothing.
    expect(screen.queryByText(/agent-link-drawer/)).not.toBeInTheDocument();
  });

  it("shows the new secret once, and closes only after it is saved", async () => {
    renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Rotate secret" }),
    );

    expect(await screen.findByDisplayValue("new-secret")).toBeVisible();
    expect(state.rotate).toHaveBeenCalledWith("acc-1");
    expect(screen.getByText("new-secret").tagName).toBe("MARK");
    const done = screen.getByRole("button", { name: "Done" });
    expect(done).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(done);
    await waitFor(() =>
      expect(screen.queryByDisplayValue("new-secret")).not.toBeInTheDocument(),
    );
  });

  it("keeps the secret when the change is not confirmed", async () => {
    state.prompt.mockResolvedValue(false);
    renderSection();
    await userEvent.click(
      screen.getByRole("button", { name: "Rotate secret" }),
    );

    expect(state.rotate).not.toHaveBeenCalled();
  });

  it("hides the change from members who may not update channels", () => {
    state.canUpdate = false;
    renderSection();
    expect(screen.queryByText("Rotate secret")).not.toBeInTheDocument();
  });

  it("renders nothing for other channels", () => {
    const { container } = render(
      <AccountApiChannelSection
        item={{ id: "acc-2", type: "TELEGRAM_BOT" } as never}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
