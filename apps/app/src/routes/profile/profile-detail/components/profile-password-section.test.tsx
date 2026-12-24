import i18n from "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

const changePassword = vi.hoisted(() => vi.fn());
const state = vi.hoisted(() => ({ isLoading: false }));
vi.mock("@/hooks/api", () => ({
  useChangePassword: () => ({ changePassword, isLoading: state.isLoading }),
}));

import { ProfilePasswordSection } from "./profile-password-section";

describe("ProfilePasswordSection", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("keeps the fields folded until the owner asks to change it", async () => {
    changePassword.mockResolvedValue({});
    render(<ProfilePasswordSection />);

    expect(screen.getByRole("heading", { name: "Mật khẩu" })).toBeTruthy();
    expect(screen.queryByLabelText("Mật khẩu hiện tại")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));

    fireEvent.change(screen.getByLabelText("Mật khẩu hiện tại"), {
      target: { value: "Old-pass1" },
    });
    fireEvent.change(screen.getByLabelText("Mật khẩu mới"), {
      target: { value: "New-pass12" },
    });
    fireEvent.change(screen.getByLabelText("Nhập lại mật khẩu mới"), {
      target: { value: "New-pass12" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));

    await waitFor(() =>
      expect(changePassword).toHaveBeenCalledWith({
        oldPassword: "Old-pass1",
        newPassword: "New-pass12",
      }),
    );
    // Folds again once it is changed.
    await waitFor(() =>
      expect(screen.queryByLabelText("Mật khẩu hiện tại")).toBeNull(),
    );
  });

  it("folds the fields back on Hủy", () => {
    render(<ProfilePasswordSection />);

    fireEvent.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));

    expect(screen.queryByLabelText("Mật khẩu hiện tại")).toBeNull();
  });

  // Cancelling mid-request would fold the form while the password still
  // changes.
  it("keeps Hủy off while the password is being changed", () => {
    state.isLoading = true;
    render(<ProfilePasswordSection />);

    fireEvent.click(screen.getByRole("button", { name: "Đổi mật khẩu" }));

    expect(
      screen.getByRole("button", { name: "Hủy" }).hasAttribute("disabled"),
    ).toBe(true);
    state.isLoading = false;
  });
});
