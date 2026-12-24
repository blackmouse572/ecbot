import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import type { RoleGetResponseDto } from "@repo/client";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ role: undefined as unknown }));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/workspace-roles", () => ({
  useWorkspaceRole: () => ({ role: state.role, isLoading: false }),
  useDeleteWorkspaceRole: () => ({ mutateAsync: vi.fn() }),
}));

import { RoleDetail } from "./role-detail";

const role = (over: Partial<RoleGetResponseDto>) =>
  ({
    id: "r1",
    name: "Sales",
    description: "Chats with customers.",
    type: "WORKSPACE_MEMBER",
    isActive: true,
    memberCount: 4,
    permissions: [
      { subject: "CONVERSATION", action: ["read"] },
      { subject: "ORDER", action: ["manage"] },
    ],
    createdAt: "2026-11-14T00:00:00Z",
    updatedAt: "2026-11-14T00:00:00Z",
    ...over,
  }) as RoleGetResponseDto;

const renderIt = (value: RoleGetResponseDto) => {
  state.role = value;
  return render(
    <TooltipProvider>
      <MemoryRouter initialEntries={["/lumi/settings/roles/r1"]}>
        <RoleDetail />
      </MemoryRouter>
    </TooltipProvider>,
  );
};

const accessCard = () => screen.getByRole("list", { name: "Quyền" });

describe("RoleDetail", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("heads a built-in role in Vietnamese, with who holds it", () => {
    renderIt(role({}));

    expect(screen.getByRole("heading", { name: "Bán hàng" })).toBeTruthy();
    expect(screen.getByText("Mặc định")).toBeTruthy();
    expect(screen.queryByText("WORKSPACE_MEMBER")).toBeNull();
    expect(
      screen.getByRole("link", { name: "4 người" }).getAttribute("href"),
    ).toBe("/lumi/settings/members?role=r1");
    // Never edited since it was made.
    expect(screen.getByTestId("role-updated-at").textContent).toBe("-");
    // Built-in roles hold permissions the form cannot show.
    expect(screen.queryByRole("link", { name: "Chỉnh sửa" })).toBeNull();
  });

  it("says no one holds a role nobody has", () => {
    renderIt(role({ memberCount: 0 }));

    expect(screen.getByText("Chưa ai")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /người/ })).toBeNull();
  });

  it("reads the permissions as one line per area, then what is left out", () => {
    renderIt(role({}));
    const card = within(accessCard());

    const rows = card.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      "Hội thoạiChỉ xem",
      "Đơn hàngToàn quyền",
      "Không có quyềnKhách hàng, Tiếp thị, Agent, Kiến thức, Quy trình, Công cụ, Xuất và xóa dữ liệu khách, Đội ngũ, API key, Cài đặt workspace",
    ]);
  });

  it("gives the owner full access everywhere", () => {
    renderIt(
      role({ name: "Owner - Lumi", type: "WORKSPACE_OWNER", permissions: [] }),
    );
    const card = within(accessCard());

    expect(card.getAllByText("Toàn quyền")).toHaveLength(12);
    expect(card.queryByText("Không có quyền")).toBeNull();
  });

  it("lets a custom role be edited, keeping its own name", () => {
    renderIt(
      role({
        name: "Thu ngân ca tối",
        type: "USER",
        updatedAt: "2026-11-20T08:00:00Z",
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Thu ngân ca tối" }),
    ).toBeTruthy();
    expect(screen.getByText("Của shop")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Chỉnh sửa" }).getAttribute("href"),
    ).toBe("/lumi/settings/roles/r1/edit");
    expect(screen.getByTestId("role-updated-at").textContent).not.toBe("-");
  });
});
