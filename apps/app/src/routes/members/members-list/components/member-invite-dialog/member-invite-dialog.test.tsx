import { Toaster } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import i18n from "@/i18n";

const { inviteUser, onOpenChange } = vi.hoisted(() => ({
  inviteUser: vi.fn(),
  onOpenChange: vi.fn(),
}));

vi.mock("@/hooks/api", () => ({
  useWorkspace: () => ({ workspace: { invitationCode: "ABC123" } }),
  useInviteUser: () => ({ mutateAsync: inviteUser }),
}));

vi.mock("@/hooks/api/workspace-roles", () => ({
  useWorkspaceRoles: () => ({
    roles: [
      {
        id: "r-owner",
        name: "Owner - Shop",
        type: "WORKSPACE_OWNER",
        isActive: true,
      },
      {
        id: "r-admin",
        name: "Manager",
        type: "WORKSPACE_MEMBER",
        isActive: true,
      },
      {
        id: "r-member",
        name: "Sales",
        type: "WORKSPACE_MEMBER",
        isActive: true,
      },
    ],
  }),
}));

import { MemberInviteDialog } from "./member-invite-dialog";

const renderDialog = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <Toaster />
      <MemberInviteDialog open onOpenChange={onOpenChange} />
    </I18nextProvider>,
  );

const emailBox = () => screen.getByLabelText("Email");
const type = (value: string) => {
  fireEvent.change(emailBox(), { target: { value } });
  fireEvent.keyDown(emailBox(), { key: "Enter" });
};

describe("MemberInviteDialog", () => {
  beforeAll(() => i18n.changeLanguage("vi"));
  beforeEach(() => {
    inviteUser.mockReset().mockResolvedValue({});
    onOpenChange.mockReset();
  });

  it("collects emails as chips and sends one invite each with the picked role", async () => {
    renderDialog();

    type("mai@lumi.vn");
    type("tuan@gmail.com");
    type("not-an-email");
    expect(screen.getByText("mai@lumi.vn")).toBeTruthy();
    expect(screen.getByText("tuan@gmail.com")).toBeTruthy();
    // Bán hàng is the default role.
    expect(screen.getByRole("combobox").textContent).toContain("Bán hàng");

    fireEvent.click(screen.getByRole("button", { name: "Gửi 2 lời mời" }));

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(inviteUser).toHaveBeenCalledWith({
      invitedEmail: "mai@lumi.vn",
      roleId: "r-member",
    });
    expect(inviteUser).toHaveBeenCalledWith({
      invitedEmail: "tuan@gmail.com",
      roleId: "r-member",
    });
  });

  it("splits pasted addresses and drops a chip with its ×", () => {
    renderDialog();

    fireEvent.change(emailBox(), {
      target: { value: "a@x.vn, b@x.vn c@x.vn," },
    });
    expect(screen.getByRole("button", { name: "Gửi 3 lời mời" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Bỏ b@x.vn" }));
    expect(screen.getByRole("button", { name: "Gửi 2 lời mời" })).toBeTruthy();
  });

  it("keeps the addresses that failed, with the reason", async () => {
    inviteUser.mockImplementation(
      ({ invitedEmail }: { invitedEmail: string }) =>
        invitedEmail === "b@x.vn"
          ? Promise.reject({
              response: { data: { message: "Đã là thành viên" } },
            })
          : Promise.resolve({}),
    );
    renderDialog();
    type("a@x.vn");
    type("b@x.vn");

    fireEvent.click(screen.getByRole("button", { name: "Gửi 2 lời mời" }));

    expect(await screen.findByText(/b@x.vn: Đã là thành viên/)).toBeTruthy();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.queryByText("a@x.vn")).toBeNull();
    expect(screen.getByRole("button", { name: "Gửi 1 lời mời" })).toBeTruthy();
  });

  it("offers nothing to send until an email is in", () => {
    renderDialog();

    expect(
      (screen.getByRole("button", { name: /^Gửi/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText("ABC123")).toBeTruthy();
  });
});
