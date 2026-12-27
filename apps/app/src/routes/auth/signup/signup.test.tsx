import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const { instance } = vi.hoisted(() => ({
  instance: { setupRequired: false, signUpOpen: false, emailEnabled: true },
}));

vi.mock("@/hooks/api/instance", () => ({
  useInstance: () => ({ instance, isLoading: false }),
}));
vi.mock("@/hooks/api", () => ({
  useAllCountriesShare: () => ({ countries: [], isFetching: false }),
}));
vi.mock("@/hooks/api/auth", () => ({
  useSignUpWithEmailPass: () => ({ signUp: vi.fn(), isLoading: false }),
}));
vi.mock("@repo/auth/components", () => ({
  RegisterForm: () => <p>register form</p>,
}));
vi.mock("../components/social-login", () => ({ SocialLogin: () => null }));

import { SignUpPage } from "./signup";

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("SignUpPage while sign-up is closed", () => {
  it("sends a visitor without an invite to sign-in", () => {
    renderAt("/signup");

    expect(screen.getByText("login page")).toBeInTheDocument();
  });

  it("lets someone with an invite link create their account", () => {
    renderAt(`/signup?redirect=${encodeURIComponent("/join?tokens=a.b.c")}`);

    expect(screen.getByText("register form")).toBeInTheDocument();
  });
});
