import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusAlertCard } from "./status-alert-card";

describe("StatusAlertCard", () => {
  it("renders the title, description and action", () => {
    render(
      <StatusAlertCard
        title="Connected"
        description="Ready"
        action={<a href="/x">Open</a>}
      />,
    );
    expect(screen.getByText("Connected")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open" })).toBeInTheDocument();
  });

  it("omits the description and action when not given", () => {
    render(<StatusAlertCard title="Connected" />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("marks the card with a dither in its state colour", () => {
    const { container } = render(
      <StatusAlertCard title="Failing" tone="orange" />,
    );
    // From the bottom-right corner, as Doop 05b (desktop) and 05d (phone).
    const dither = container.querySelector("[aria-hidden] ellipse");
    expect(dither?.getAttribute("cy")).toBe("100%");
    expect(dither?.getAttribute("rx")).toBe("112");
  });

  it("has no dither on a plain status card", () => {
    const { container } = render(<StatusAlertCard title="Connected" />);
    expect(container.querySelector("[aria-hidden] ellipse")).toBeNull();
  });
});
