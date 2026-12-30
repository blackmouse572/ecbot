import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SubtleNumber } from "./subtle-number";

const slots = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-slot]")].map((slot) => ({
    old: slot.querySelector("[data-old]")?.textContent ?? null,
    next: slot.querySelector("[data-new]")?.textContent,
  }));

describe("SubtleNumber", () => {
  it("shows the number as plain text on first render, with no motion", () => {
    const { container } = render(<SubtleNumber value={1284} />);
    expect(screen.getByText("1284")).toBeTruthy();
    expect(slots(container)).toEqual([]);
  });

  it("swaps only the digits that changed", () => {
    const { container, rerender } = render(<SubtleNumber value={1284} />);
    rerender(<SubtleNumber value={1294} />);
    expect(slots(container)).toEqual([{ old: "8", next: "9" }]);
    expect(container.textContent).toContain("12");
  });

  it("rises when the number goes up and falls when it goes down", () => {
    const { container, rerender } = render(<SubtleNumber value={12} />);
    const root = () => container.firstElementChild as HTMLElement;
    rerender(<SubtleNumber value={13} />);
    expect(root().style.getPropertyValue("--subtle-dir")).toBe("1");
    rerender(<SubtleNumber value={11} />);
    expect(root().style.getPropertyValue("--subtle-dir")).toBe("-1");
  });

  it("fades every digit in when the length changes", () => {
    const { container, rerender } = render(<SubtleNumber value={9} />);
    rerender(<SubtleNumber value={10} />);
    expect(slots(container)).toEqual([
      { old: null, next: "1" },
      { old: null, next: "0" },
    ]);
  });

  it("reads the whole formatted number to screen readers once", () => {
    render(<SubtleNumber value={80} format={(n) => `${n}%`} />);
    expect(screen.getByLabelText("80%")).toBeTruthy();
  });
});
