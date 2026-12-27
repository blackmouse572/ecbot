import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";

const { state, setup, signIn, setAuth } = vi.hoisted(() => ({
  state: {
    instance: { setupRequired: true, signUpOpen: true, emailEnabled: false },
    isLoading: false,
    token: null as string | null,
  },
  setup: vi.fn(async () => undefined),
  signIn: vi.fn(async () => ({ accessToken: "token-1" })),
  setAuth: vi.fn(),
}));

vi.mock("@/hooks/api/instance", () => ({
  useInstance: () => ({
    instance: state.instance,
    isLoading: state.isLoading,
  }),
  useInstanceSetup: () => ({ mutateAsync: setup, isPending: false }),
}));

vi.mock("@/hooks/api/auth", () => ({
  useSignInWithEmailPass: () => ({ mutateAsync: signIn, isPending: false }),
}));

vi.mock("@/modules/auth", () => ({
  useAuth: () => [state.token, setAuth],
  useAuthToken: () => state.token,
  loginRedirectTarget: () => "/",
}));

import { SetupPage } from "./setup";

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/setup"]}>
      <Routes>
        <Route path="/setup" element={<SetupPage />} />
        <Route path="/login" element={<p>login page</p>} />
        <Route path="/" element={<p>home page</p>} />
        <Route path="/setup/ai" element={<p>ai step</p>} />
      </Routes>
    </MemoryRouter>,
  );

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("SetupPage", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  beforeEach(() => {
    state.instance = {
      setupRequired: true,
      signUpOpen: true,
      emailEnabled: false,
    };
    state.isLoading = false;
    state.token = null;
    setup.mockClear();
    signIn.mockClear();
    setAuth.mockClear();
  });

  it("creates the admin with sign-up off by default, then signs in", async () => {
    renderPage();

    fill("Họ và tên", "Lan Nguyen");
    fill("Email", "lan@example.vn");
    fill("Mật khẩu", "Abcdef12");
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));

    await waitFor(() =>
      expect(setup).toHaveBeenCalledWith({
        name: "Lan Nguyen",
        email: "lan@example.vn",
        password: "Abcdef12",
        signUpOpen: false,
      }),
    );
    await waitFor(() =>
      expect(signIn).toHaveBeenCalledWith({
        email: "lan@example.vn",
        password: "Abcdef12",
        rememberMe: true,
      }),
    );
    expect(setAuth).toHaveBeenCalledWith("token-1");
    // Step 2: connect the AI.
    expect(await screen.findByText("ai step")).toBeInTheDocument();
  });

  it("says in words what is missing, not the schema's code", async () => {
    renderPage();

    fill("Email", "lan");
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));

    expect(await screen.findByText("Nhập họ và tên.")).toBeInTheDocument();
    expect(screen.getByText("Nhập email hợp lệ.")).toBeInTheDocument();
    expect(screen.queryByText("required")).not.toBeInTheDocument();
  });

  it("refuses a weak password before calling the server", async () => {
    renderPage();

    fill("Họ và tên", "Lan Nguyen");
    fill("Email", "lan@example.vn");
    fill("Mật khẩu", "short");
    fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));

    expect(
      await screen.findByText(
        "Mật khẩu cần ít nhất 8 ký tự, gồm chữ số, chữ thường và chữ hoa.",
      ),
    ).toBeInTheDocument();
    expect(setup).not.toHaveBeenCalled();
  });

  it("rates the password with the shared strength meter as it is typed", () => {
    renderPage();

    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    fill("Mật khẩu", "Abcdef12");
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "4",
    );
  });

  it("brings the headings in with the shared text-rise motion", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1 })).toHaveClass(
      "animate-text-rise",
    );
    expect(screen.getByRole("heading", { level: 2 })).toHaveClass(
      "animate-text-rise",
    );
    for (const label of ["Họ và tên", "Email", "Mật khẩu"]) {
      expect(
        screen
          .getByLabelText(label, { exact: true })
          .closest(".animate-text-rise"),
      ).not.toBeNull();
    }
    expect(
      screen
        .getByRole("button", { name: "Tiếp tục" })
        .closest(".animate-text-rise"),
    ).not.toBeNull();
    for (const row of screen.getAllByRole("listitem")) {
      expect(row).toHaveClass("animate-reveal");
    }
  });

  it("sends people to sign-in once the server has an account", () => {
    state.instance = {
      setupRequired: false,
      signUpOpen: true,
      emailEnabled: false,
    };
    renderPage();

    expect(screen.getByText("login page")).toBeInTheDocument();
  });

  it("shows whether email is set up in the server panel", () => {
    state.instance = { ...state.instance, emailEnabled: true };
    renderPage();

    expect(screen.getByText("Gửi email")).toBeInTheDocument();
    expect(screen.getByText("Đã cài")).toBeInTheDocument();
  });
});
