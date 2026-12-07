import i18n from "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

const changePassword = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/api", () => ({
  useChangePassword: () => ({ changePassword, isLoading: false }),
}));

import { ProfilePasswordSection } from "./profile-password-section";

describe("ProfilePasswordSection", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("labels each field and changes the password from Hồ sơ", async () => {
    changePassword.mockResolvedValue({});
    render(<ProfilePasswordSection />);

    expect(screen.getByRole("heading", { name: "Đổi mật khẩu" })).toBeTruthy();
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
  });
});
