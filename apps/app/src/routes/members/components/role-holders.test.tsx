import i18n from "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

import { RoleHolders } from "./role-holders";
import { RoleKindBadge } from "./role-kind-badge";

const Where = () => {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
};

describe("role cells", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("names who made a role", () => {
    render(
      <>
        <RoleKindBadge type="WORKSPACE_MEMBER" />
        <RoleKindBadge type="WORKSPACE_OWNER" />
        <RoleKindBadge type="USER" />
      </>,
    );
    expect(screen.getAllByText("Mặc định")).toHaveLength(2);
    expect(screen.getByText("Của shop")).toBeInTheDocument();
  });

  it("says Chưa ai when nobody holds the role", () => {
    render(<RoleHolders roleId="r1" count={0} />, { wrapper: MemoryRouter });
    expect(screen.getByText("Chưa ai")).toBeInTheDocument();
  });

  // The row is a link to the role, so the count must open Đội ngũ instead.
  it("opens Đội ngũ filtered to the role from inside a row", () => {
    const openRole = vi.fn();
    render(
      <MemoryRouter initialEntries={["/lumi/settings/roles"]}>
        <Routes>
          <Route
            path="*"
            element={
              <div onClick={openRole}>
                <RoleHolders roleId="r1" count={3} inRow />
                <Where />
              </div>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "3 người" }));

    expect(
      screen.getByText("/lumi/settings/members?role=r1"),
    ).toBeInTheDocument();
    expect(openRole).not.toHaveBeenCalled();
  });
});
