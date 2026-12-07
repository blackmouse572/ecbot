import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import type { RoleGetResponseDto } from "@repo/client";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  role: undefined as unknown,
  memberQuery: undefined as unknown,
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/workspace-roles", () => ({
  useWorkspaceRole: () => ({ role: state.role, isLoading: false }),
  useDeleteWorkspaceRole: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock("@/hooks/api/workspace-member", () => ({
  useWorkspaceMembers: (query: unknown) => {
    state.memberQuery = query;
    return { count: 4, members: [], isLoading: false };
  },
}));

import { RoleDetail } from "./role-detail";

const role = (over: Partial<RoleGetResponseDto>) =>
  ({
    id: "r1",
    name: "Sales",
    description: "Chats with customers.",
    type: "WORKSPACE_MEMBER",
    isActive: true,
    permissions: [
      { subject: "CONVERSATION", action: ["manage"] },
      { subject: "CHATBOT", action: ["read"] },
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

describe("RoleDetail", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("heads a built-in role in Vietnamese, with its members and no raw type", () => {
    renderIt(role({}));

    expect(screen.getByRole("heading", { name: "Bán hàng" })).toBeTruthy();
    expect(screen.getByText("Vai trò mặc định")).toBeTruthy();
    expect(screen.queryByText("WORKSPACE_MEMBER")).toBeNull();
    expect(state.memberQuery).toMatchObject({ role: "r1" });
    expect(screen.getByText("4")).toBeTruthy();
    // Never edited since it was made.
    expect(screen.getByTestId("role-updated-at").textContent).toBe("-");
    // Built-in roles hold permissions the form cannot show.
    expect(screen.queryByRole("link", { name: "Chỉnh sửa" })).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("shows the permissions as the create form's matrix, read-only", () => {
    renderIt(role({}));

    const full = screen.getByRole("radio", {
      name: "Hội thoại: Toàn quyền",
    }) as HTMLButtonElement;
    expect(full.getAttribute("data-state")).toBe("checked");
    expect(full.disabled).toBe(true);
    expect(
      screen
        .getByRole("radio", { name: "Agent: Chỉ xem" })
        .getAttribute("data-state"),
    ).toBe("checked");
    expect(
      screen
        .getByRole("radio", { name: "Tiếp thị: Không có quyền" })
        .getAttribute("data-state"),
    ).toBe("checked");
  });

  it("lets a custom role be edited, keeping its own name", () => {
    renderIt(
      role({
        name: "Chăm sóc VIP",
        type: "USER",
        updatedAt: "2026-11-20T08:00:00Z",
      }),
    );

    expect(screen.getByRole("heading", { name: "Chăm sóc VIP" })).toBeTruthy();
    expect(screen.queryByText("Vai trò mặc định")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Chỉnh sửa" }).getAttribute("href"),
    ).toBe("/lumi/settings/roles/r1/edit");
    expect(screen.getByTestId("role-updated-at").textContent).not.toBe("-");
  });
});
