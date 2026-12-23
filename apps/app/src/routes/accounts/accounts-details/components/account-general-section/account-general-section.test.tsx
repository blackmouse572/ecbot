import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@/i18n";
import { describe, expect, it, vi } from "vitest";

const prompt = vi.fn(async () => true);
const unlink = vi.fn(async () => undefined);
const setPaused = vi.fn();

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    usePrompt: () => prompt,
    toast: { success: vi.fn(), error: vi.fn() },
  };
});

vi.mock("@repo/ui/common-components", () => ({
  ActionMenu: ({
    groups,
  }: {
    groups: { actions: { label: string; onClick?: () => void }[] }[];
  }) => (
    <div>
      {groups
        .flatMap((group) => group.actions)
        .map((action) => (
          <button key={action.label} onClick={action.onClick}>
            {action.label}
          </button>
        ))}
    </div>
  ),
}));

let phone = false;
vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => phone }));

vi.mock("@/hooks/api/accounts", () => ({
  useUnLinkAccount: () => ({ mutateAsync: unlink }),
  useUpdateRepliesPaused: () => ({ mutate: setPaused, isPending: false }),
}));

import { AccountGeneralSection } from "./account-general-section";

describe("AccountGeneralSection", () => {
  it("goes back to the channel list after the channel is disconnected", async () => {
    render(
      <MemoryRouter initialEntries={["/acme/accounts/acc-1"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/accounts/:id"
            element={
              <AccountGeneralSection
                item={
                  {
                    id: "acc-1",
                    name: "Shop",
                    link: "",
                    status: "ACTIVE",
                  } as never
                }
              />
            }
          />
          <Route
            path="/:workspaceSlug/accounts"
            element={<div>channel-list</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Unlink Account" }));

    await waitFor(() =>
      expect(screen.getByText("channel-list")).toBeInTheDocument(),
    );
    expect(unlink).toHaveBeenCalledWith("acc-1");
  });

  const renderSection = (item: object) =>
    render(
      <MemoryRouter initialEntries={["/acme/accounts/acc-1"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/accounts/:id"
            element={
              <AccountGeneralSection
                item={
                  {
                    id: "acc-1",
                    name: "Shop",
                    link: "",
                    status: "ACTIVE",
                    ...item,
                  } as never
                }
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

  it("switches the bot off on the channel", () => {
    renderSection({ repliesPaused: false });

    const toggle = screen.getByRole("switch", { name: "Agent replies" });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    expect(setPaused).toHaveBeenCalledWith(true, expect.anything());
  });

  it("shows a paused channel switched off", () => {
    renderSection({ repliesPaused: true });

    expect(
      screen.getByRole("switch", { name: "Agent replies" }),
    ).not.toBeChecked();
  });

  it("names the platform and the day the channel was connected", () => {
    const thisYear = new Date().getFullYear();
    renderSection({
      type: "ZALO_PAGE",
      createdAt: new Date(thisYear, 0, 8, 10).toISOString(),
    });

    expect(screen.getByText("Zalo")).toBeInTheDocument();
    expect(screen.getByText("· Connected since 8 Jan")).toBeInTheDocument();
  });

  it("shows the page link instead of the platform when there is one", () => {
    const thisYear = new Date().getFullYear();
    renderSection({
      type: "FACEBOOK_PAGE",
      link: "https://facebook.com/lumicoffee",
      createdAt: new Date(thisYear, 0, 8, 10).toISOString(),
    });

    expect(screen.getByText("facebook.com/lumicoffee")).toBeInTheDocument();
    expect(screen.queryByText("Facebook")).toBeNull();
  });

  it("opens the conversations of this channel", () => {
    renderSection({});

    expect(
      screen.getByRole("link", { name: "View conversations" }),
    ).toHaveAttribute("href", "/acme/conversations?conv_account=acc-1");
  });

  it("moves View conversations into the menu on a phone", () => {
    phone = true;
    renderSection({});
    phone = false;

    expect(
      screen.queryByRole("link", { name: "View conversations" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "View conversations" }),
    ).toBeInTheDocument();
  });

  it("has no switch on a channel that is not connected", () => {
    renderSection({ status: "INACTIVE" });

    expect(screen.queryByRole("switch")).toBeNull();
  });
});
