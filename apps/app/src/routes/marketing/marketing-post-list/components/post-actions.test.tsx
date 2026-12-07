import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deletePost = vi.fn();
const remove = vi.fn();
const prompt = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/api/marketing-posts", () => ({
  useDeleteMarketingPost: () => ({ mutateAsync: deletePost }),
  useRetryMarketingPost: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "ws" }),
}));
vi.mock("@/hooks/use-undoable-delete", () => ({
  useUndoableDelete: () => ({ remove }),
}));
vi.mock("@medusajs/ui", async (importActual) => ({
  ...(await importActual<typeof import("@medusajs/ui")>()),
  usePrompt: () => prompt,
}));
// The real menu opens in a portal; a flat list is enough to pick an action.
vi.mock("@repo/ui/common-components", () => ({
  ActionMenu: ({
    groups,
  }: {
    groups: { actions: { label: string; onClick: () => void }[] }[];
  }) =>
    groups
      .flatMap((g) => g.actions)
      .map((a) => (
        <button key={a.label} onClick={a.onClick}>
          {a.label}
        </button>
      )),
}));

import { PostActions } from "./post-actions";

const post = (status: string) =>
  ({ id: "p1", status, targets: [] }) as unknown as MarketingPostGetResponseDto;

beforeEach(() => {
  remove.mockReset();
  prompt.mockReset().mockResolvedValue(false);
});

describe("PostActions", () => {
  it("deletes a draft at once with Hoàn tác", async () => {
    render(<PostActions post={post("DRAFT")} />, { wrapper: MemoryRouter });

    await userEvent.setup().click(screen.getByText("actions.delete"));
    await remove.mock.calls[0][0].commit();

    expect(prompt).not.toHaveBeenCalled();
    expect(deletePost).toHaveBeenCalledWith("p1");
  });

  it("asks first for a scheduled post, which could go out meanwhile", async () => {
    render(<PostActions post={post("SCHEDULED")} />, { wrapper: MemoryRouter });

    await userEvent.setup().click(screen.getByText("actions.delete"));

    expect(prompt).toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });
});
