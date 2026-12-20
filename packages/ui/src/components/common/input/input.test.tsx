import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";

describe("Input", () => {
  it("keeps the error message clear of the field above it", () => {
    render(<Input errorMessage="Enter a valid email." />);

    expect(screen.getByText("Enter a valid email.")).toHaveClass("mt-1");
  });

  it("shows no message without an error", () => {
    render(<Input />);

    expect(screen.queryByRole("paragraph")).toBeNull();
    expect(screen.getByRole("textbox")).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});
