import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const setPaused = vi.hoisted(() => vi.fn());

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

vi.mock("@/hooks/api", () => ({
  useUnLinkAccount: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock("@/hooks/api/accounts", () => ({
  useUpdateRepliesPaused: () => ({ mutate: setPaused, isPending: false }),
}));

import { AccountActions } from "./account-actions";

const renderActions = (
  patch: Partial<{ status: "ACTIVE" | "INACTIVE"; repliesPaused: boolean }>,
) =>
  render(
    <MemoryRouter initialEntries={["/acme/accounts"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/accounts"
          element={
            <AccountActions
              item={{
                id: "acc-1",
                link: "https://zalo.me/lumi",
                status: "ACTIVE",
                repliesPaused: false,
                ...patch,
              }}
            />
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe("AccountActions", () => {
  it("deactivates a running channel", () => {
    setPaused.mockClear();
    renderActions({});

    expect(screen.queryByRole("button", { name: "Activate" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    expect(setPaused).toHaveBeenCalledWith(true);
  });

  it("activates a paused channel", () => {
    setPaused.mockClear();
    renderActions({ repliesPaused: true });

    expect(screen.queryByRole("button", { name: "Deactivate" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));
    expect(setPaused).toHaveBeenCalledWith(false);
  });

  it("offers neither on a disconnected channel", () => {
    renderActions({ status: "INACTIVE" });

    expect(screen.queryByRole("button", { name: "Activate" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Deactivate" })).toBeNull();
  });
});
