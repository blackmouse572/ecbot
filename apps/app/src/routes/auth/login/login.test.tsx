import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const render = (ui: ReactElement) =>
  rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

const { promptFn, toastError } = vi.hoisted(() => ({
  promptFn: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    toast: { success: vi.fn(), error: toastError },
    usePrompt: () => promptFn,
  };
});

vi.mock("react-i18next", async () => {
  const actual =
    await vi.importActual<typeof import("react-i18next")>("react-i18next");
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => key,
      i18n: { language: "en" },
    }),
    Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
  };
});

vi.mock("@repo/auth/components", () => ({
  LoginForm: ({
    onSubmit,
  }: {
    onSubmit: (data: { email: string; password: string }) => Promise<void>;
  }) => (
    <button
      type="button"
      onClick={() => onSubmit({ email: "user@x.com", password: "password123" })}
    >
      submit-login
    </button>
  ),
}));

vi.mock("@/modules/auth", () => ({
  useAuth: () => [null, vi.fn()],
}));

vi.mock("../components/social-login", () => ({
  SocialLogin: () => null,
}));

vi.mock("./login-mfa-step", () => ({
  LoginMfaStep: ({ mfaToken }: { mfaToken: string }) => (
    <div>mfa-step:{mfaToken}</div>
  ),
}));

const { mutateAsync, setNextError, setNextData } = vi.hoisted(() => {
  let nextError: {
    statusCode?: number;
    message: string;
    data?: { id: string };
  } | null = null;
  let nextData: unknown = { accessToken: "tok" };
  return {
    setNextError: (error: typeof nextError) => {
      nextError = error;
    },
    setNextData: (data: unknown) => {
      nextData = data;
    },
    mutateAsync: vi.fn(async (_payload: unknown, options: A) => {
      if (nextError) {
        options?.onError?.(nextError);
      } else {
        options?.onSuccess?.(nextData);
      }
    }),
  };
});

vi.mock("@/hooks/api/auth", () => ({
  useSignInWithEmailPass: () => ({ mutateAsync, isPending: false }),
  USER_BLOCKED_FORBIDDEN_STATUS_CODE: 5159,
  USER_EMAIL_NOT_VERIFIED_STATUS_CODE: 5167,
}));

const { instance } = vi.hoisted(() => ({
  instance: { setupRequired: false, signUpOpen: true, emailEnabled: true },
}));
vi.mock("@/hooks/api/instance", () => ({
  useInstance: () => ({ instance, isLoading: false }),
}));

import { LoginPage } from "./login";

describe("LoginPage", () => {
  beforeEach(() => {
    setNextError(null);
    setNextData({ accessToken: "tok" });
    promptFn.mockClear();
    toastError.mockClear();
    mutateAsync.mockClear();
  });

  afterEach(() => {
    vi.clearAllMocks();
    Object.assign(instance, { signUpOpen: true, emailEnabled: true });
  });

  it("hides the sign-up link while this server only takes invited people", () => {
    instance.signUpOpen = false;
    render(<LoginPage />);

    expect(
      screen.queryByText("app.auth.login.actions.signUpRedirect"),
    ).not.toBeInTheDocument();
  });

  it("keeps the sign-up link for someone holding an invite link", () => {
    instance.signUpOpen = false;
    rtlRender(
      <MemoryRouter
        initialEntries={[
          `/login?redirect=${encodeURIComponent("/join?tokens=a.b.c")}`,
        ]}
      >
        <LoginPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByText("app.auth.login.actions.signUpRedirect"),
    ).toBeInTheDocument();
  });

  it("hides the reset link when the server cannot send email", () => {
    instance.emailEnabled = false;
    render(<LoginPage />);

    expect(
      screen.queryByText("actions.forgotPassword"),
    ).not.toBeInTheDocument();
  });

  it("shows an alert modal (usePrompt) when login fails because the user is banned", async () => {
    setNextError({ statusCode: 5159, message: "user.error.blocked" });
    render(<LoginPage />);

    fireEvent.click(screen.getByText("submit-login"));

    await vi.waitFor(() => expect(promptFn).toHaveBeenCalledTimes(1));
    expect(promptFn).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "errors.banned.title",
        description: "errors.banned.description",
        confirmText: "actions.ok",
      }),
    );
    expect(toastError).not.toHaveBeenCalled();
  });

  it("shows a toast (not the alert modal) for a non-banned login error", async () => {
    setNextError({ statusCode: 5157, message: "user.error.inactive" });
    render(<LoginPage />);

    fireEvent.click(screen.getByText("submit-login"));

    await vi.waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(toastError).toHaveBeenCalledWith("user.error.inactive");
    expect(promptFn).not.toHaveBeenCalled();
  });

  it("sends an unverified user to the code page instead of a dead end", async () => {
    setNextError({
      statusCode: 5167,
      message: "user.error.emailNotVerified",
      data: { id: "user-9" },
    });
    const VerifyPage = () => <div>verify:{useLocation().search}</div>;
    rtlRender(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify-email" element={<VerifyPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText("submit-login"));

    expect(
      await screen.findByText("verify:?email=user%40x.com&userId=user-9"),
    ).toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("keeps the invite link when sending an unverified user to the code page", async () => {
    setNextError({
      statusCode: 5167,
      message: "user.error.emailNotVerified",
      data: { id: "user-9" },
    });
    const VerifyPage = () => <div>verify:{useLocation().search}</div>;
    rtlRender(
      <MemoryRouter
        initialEntries={["/login?redirect=%2Fjoin%3Ftokens%3Da.b.c"]}
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify-email" element={<VerifyPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText("submit-login"));

    expect(
      await screen.findByText(
        "verify:?email=user%40x.com&userId=user-9&redirect=%2Fjoin%3Ftokens%3Da.b.c",
      ),
    ).toBeInTheDocument();
  });

  it("switches to the code step when the API answers with an MFA challenge", async () => {
    setNextData({ mfaRequired: true, mfaToken: "challenge-1", expiresIn: 300 });
    render(<LoginPage />);

    fireEvent.click(screen.getByText("submit-login"));

    expect(await screen.findByText("mfa-step:challenge-1")).toBeTruthy();
    expect(screen.queryByText("submit-login")).toBeNull();
  });
});
