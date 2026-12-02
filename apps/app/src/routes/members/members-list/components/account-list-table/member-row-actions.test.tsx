import "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prompt = vi.hoisted(() => vi.fn(async () => false));
const owner = vi.hoisted(() => ({ isOwner: true }));

vi.mock("@/hooks/api", () => ({
  useMe: () => ({ user: { id: "me" } }),
  useDeleteWorkspaceMember: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/use-is-workspace-owner", () => ({
  useIsWorkspaceOwner: () => ({ isOwner: owner.isOwner, isPending: false }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "kunmart" }),
}));
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return { ...actual, usePrompt: () => prompt };
});
vi.mock("@repo/ui/common-components", () => ({
  ActionMenu: ({
    groups,
  }: {
    groups: { actions: { label: string; onClick: () => void }[] }[];
  }) => (
    <>
      {groups
        .flatMap((g) => g.actions)
        .map((a) => (
          <button key={a.label} onClick={a.onClick}>
            {a.label}
          </button>
        ))}
    </>
  ),
}));

import { MemberRowActions } from "./member-row-actions";

const renderRow = (roleType = "WORKSPACE_MEMBER", userId = "u2") =>
  render(
    <MemoryRouter>
      <MemberRowActions
        member={
          {
            id: "m1",
            user: { id: userId, name: "Lan" },
            role: { type: roleType },
          } as never
        }
      />
    </MemoryRouter>,
  );

describe("MemberRowActions", () => {
  beforeEach(() => {
    owner.isOwner = true;
  });

  it("hides the menu from members who are not the owner", () => {
    owner.isOwner = false;
    renderRow();

    expect(screen.queryByRole("button", { name: "Remove member" })).toBeNull();
  });

  it("hides the menu on the owner's own row", () => {
    renderRow("WORKSPACE_OWNER", "me");

    expect(screen.queryByRole("button", { name: "Remove member" })).toBeNull();
  });

  it("labels the remove confirmation with what it does", async () => {
    renderRow();

    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));

    await waitFor(() =>
      expect(prompt).toHaveBeenCalledWith(
        expect.objectContaining({
          confirmText: "Remove member",
          cancelText: "Cancel",
          variant: "danger",
        }),
      ),
    );
  });
});
