import { RegisterForm } from "@repo/auth/components";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

const MESSAGES = {
  emailPlaceholder: "Email",
  countryPlaceholder: "Country",
  passwordPlaceholder: "Password",
  confirmPassword: {
    placeholder: "Confirm password",
    error: { notMatchPassword: "Passwords do not match" },
  },
};

// Referrals are not live yet (#AUTH-C14): sign-up shows no referral code
// field, and the form never sends one.
describe("RegisterForm referral code", () => {
  it("renders no referral code field", () => {
    render(
      <RegisterForm
        id="f"
        locale="en"
        countries={[]}
        messages={MESSAGES}
        onSubmit={async () => {}}
      />,
    );

    expect(screen.queryByPlaceholderText("Referral code")).toBeNull();
    expect(screen.queryByPlaceholderText(/referral/i)).toBeNull();
  });
});
