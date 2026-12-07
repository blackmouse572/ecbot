import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AccountStatusCell } from "./account-status-cell";

describe("AccountStatusCell", () => {
  it("shows an active channel as active", () => {
    render(<AccountStatusCell status="ACTIVE" />);
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("shows a channel with replies paused as paused", () => {
    render(<AccountStatusCell status="ACTIVE" repliesPaused />);
    expect(screen.getByText("Paused")).toBeInTheDocument();
  });

  it("shows a failing send over a pause", () => {
    render(<AccountStatusCell status="ACTIVE" repliesPaused failing />);
    expect(screen.getByText("Failing")).toBeInTheDocument();
  });

  it("shows a blocked channel as blocked even when paused", () => {
    render(<AccountStatusCell status="BLOCKED" repliesPaused />);
    expect(screen.getByText("Blocked")).toBeInTheDocument();
  });
});
