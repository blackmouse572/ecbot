import { LoginForm } from "@repo/auth/components";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const MESSAGES = { emailPlaceholder: "Email", passwordPlaceholder: "Password" };

const renderForm = (props: Partial<React.ComponentProps<typeof LoginForm>>) =>
  render(
    <LoginForm
      locale="en"
      onSubmit={vi.fn(async () => {})}
      messages={MESSAGES}
      id="f"
      {...props}
    />,
  );

const fillCredentials = () => {
  fireEvent.change(screen.getByPlaceholderText("Email"), {
    target: { value: "person@example.com" },
  });
  fireEvent.change(screen.getByPlaceholderText("Password"), {
    target: { value: "sup3rsecret" },
  });
};

describe("LoginForm", () => {
  it("submits email and password with no security check", async () => {
    const onSubmit = vi.fn(async (_data: unknown) => {});
    renderForm({ onSubmit });

    fillCredentials();
    fireEvent.submit(document.querySelector("form")!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toStrictEqual({
      email: "person@example.com",
      password: "sup3rsecret",
    });
  });

  it("clears isSubmitting after a failed submit so the button can be retried", async () => {
    const onSubmit = vi.fn(async () => {
      throw new Error("bad credentials");
    });
    const onSubmittingChange = vi.fn();
    renderForm({ onSubmit, onSubmittingChange });

    fillCredentials();
    fireEvent.submit(document.querySelector("form")!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(onSubmittingChange).toHaveBeenLastCalledWith(false),
    );
  });
});
