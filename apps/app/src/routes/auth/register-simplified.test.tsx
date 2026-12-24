import { RegisterForm } from "@repo/auth/components";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const MESSAGES = {
  emailPlaceholder: "Email",
  countryPlaceholder: "Country",
  passwordPlaceholder: "Password",
  confirmPassword: {
    placeholder: "Confirm password",
    error: { notMatchPassword: "Passwords do not match" },
  },
};

const COUNTRIES = [
  { label: "Indonesia", value: "id-1" },
  { label: "Vietnam", value: "vn-1" },
];

const renderForm = (props: { defaultCountry?: string } = {}) => {
  const onSubmit = vi.fn(async (_data: unknown) => {});
  const { container } = render(
    <RegisterForm
      id="f"
      locale="en"
      countries={COUNTRIES}
      messages={MESSAGES}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  return { onSubmit, container };
};

const fillCredentials = () => {
  const type = (placeholder: string, value: string) =>
    fireEvent.change(screen.getByPlaceholderText(placeholder), {
      target: { value },
    });
  type("Email", "lan@shop.vn");
  type("Password", "sup3rsecret");
  type("Confirm password", "sup3rsecret");
};

describe("RegisterForm, simplified", () => {
  it("asks for no name and no terms checkbox", () => {
    renderForm();

    expect(screen.queryByPlaceholderText("Name")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("submits without ticking anything and always sends acceptTerms: true", async () => {
    const { onSubmit, container } = renderForm({ defaultCountry: "vn-1" });
    fillCredentials();

    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "lan@shop.vn",
        country: "vn-1",
        acceptTerms: true,
      }),
    );
  });

  it("hides the country picker when a country is already preselected", () => {
    renderForm({ defaultCountry: "vn-1" });

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("keeps the country picker when nothing is preselected", () => {
    renderForm();

    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });
});
