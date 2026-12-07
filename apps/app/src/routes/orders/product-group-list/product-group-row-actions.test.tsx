import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ProductGroupGetResponseDto } from "@/hooks/api/product-groups";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const deleteGroup = vi.fn();
const remove = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/api/product-groups", () => ({
  useDeleteProductGroup: () => ({ mutateAsync: deleteGroup }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "ws" }),
}));
vi.mock("@/hooks/use-undoable-delete", () => ({
  useUndoableDelete: () => ({ remove }),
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

import { ProductGroupRowActions } from "./product-group-row-actions";

describe("ProductGroupRowActions", () => {
  it("deletes at once with Hoàn tác, without a confirm", async () => {
    render(
      <ProductGroupRowActions
        group={{ id: "g1", name: "Kem" } as ProductGroupGetResponseDto}
      />,
      { wrapper: MemoryRouter },
    );

    await userEvent.setup().click(screen.getByText("actions.delete"));
    await remove.mock.calls[0][0].commit();

    expect(remove).toHaveBeenCalledWith(expect.objectContaining({ id: "g1" }));
    expect(deleteGroup).toHaveBeenCalledWith("g1");
  });
});
