import "@/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/api", () => ({ useLogout: () => () => {} }));

import { OnboardWelcomeForm } from "./onboard-welcome-form";

const renderForm = (onNext = vi.fn()) => {
  render(
    <MemoryRouter>
      <OnboardWelcomeForm onNext={onNext} />
    </MemoryRouter>,
  );
  return onNext;
};

const typeName = (value: string) =>
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });

describe("OnboardWelcomeForm", () => {
  it("hands the shop name and type to the next screen", async () => {
    const onNext = renderForm();

    typeName("Tiệm bánh Mây");
    fireEvent.click(screen.getByRole("radio", { name: /Restaurant/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Continue$/ }));

    await waitFor(() =>
      expect(onNext).toHaveBeenCalledWith(
        { name: "Tiệm bánh Mây", type: "restaurant" },
        expect.anything(),
      ),
    );
  });

  it("shows it is the first of three sign-up screens", () => {
    renderForm();

    expect(
      screen.getByRole("img", { name: "Step 1 of 3" }),
    ).toBeInTheDocument();
  });

  it("asks for the shop name before moving on", async () => {
    const onNext = renderForm();

    fireEvent.click(screen.getByRole("button", { name: /^Continue$/ }));

    expect(
      await screen.findByText("Please fill out this field"),
    ).toBeInTheDocument();
    expect(onNext).not.toHaveBeenCalled();
  });

  it("links people with a join code to joining a workspace", () => {
    renderForm();

    expect(
      screen.getByRole("link", { name: /Join a workspace/ }),
    ).toHaveAttribute("href", "/onboard/join");
  });
});
