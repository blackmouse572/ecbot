import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";

const { state, updateSignUp } = vi.hoisted(() => ({
  state: {
    instance: {
      signUpOpen: false,
      storageEnabled: true,
      emailEnabled: false,
      turnstileEnabled: false,
    },
  },
  updateSignUp: vi.fn(async (_open: boolean) => undefined),
}));

vi.mock("@/hooks/api/instance", () => ({
  useInstanceAdmin: () => ({
    instance: state.instance,
    isLoading: false,
    isError: false,
  }),
  useUpdateInstanceSignUp: () => ({
    mutateAsync: updateSignUp,
    isPending: false,
  }),
}));

import { ServerAccess } from "./server-access";

describe("ServerAccess", () => {
  beforeAll(() => i18n.changeLanguage("vi"));
  beforeEach(() => updateSignUp.mockClear());

  it("turns public sign-up on", async () => {
    render(<ServerAccess />);

    fireEvent.click(
      screen.getByRole("switch", { name: "Cho người khác tự đăng ký" }),
    );

    await waitFor(() => expect(updateSignUp).toHaveBeenCalledWith(true));
  });

  it("says which services are set up, never their keys", () => {
    render(<ServerAccess />);

    const row = (title: string) =>
      screen.getByText(title).closest("li") as HTMLElement;
    expect(row("Lưu ảnh và tệp")).toHaveTextContent("Đã cài");
    expect(row("Gửi email")).toHaveTextContent("Chưa cài");
    expect(row("Chống bot khi đăng ký")).toHaveTextContent("Chưa cài");
  });
});
