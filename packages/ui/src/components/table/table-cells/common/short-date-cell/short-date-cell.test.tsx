import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../../../../../test/i18n";
import { ShortDateCell } from "./short-date-cell";

// Monday 7 Dec 2026, 15:00: the cell reads relative to today.
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 7, 15, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ShortDateCell", () => {
  it("shows the time for today", () => {
    renderWithProviders(<ShortDateCell date={new Date(2026, 11, 7, 13, 42)} />);

    expect(screen.getByText("13:42")).toBeInTheDocument();
  });

  it("shows yesterday with its time", () => {
    renderWithProviders(<ShortDateCell date={new Date(2026, 11, 6, 21, 18)} />);

    expect(screen.getByText("Yesterday 21:18")).toBeInTheDocument();
  });

  it("shows the day and month for an older date", () => {
    renderWithProviders(<ShortDateCell date={new Date(2026, 10, 28, 8, 0)} />);

    expect(screen.getByText("28 Nov")).toBeInTheDocument();
  });

  it.each([undefined, null, "0000-00-00"])(
    "falls back to the placeholder for %s",
    (date) => {
      renderWithProviders(<ShortDateCell date={date} />);

      expect(screen.getByText("-")).toBeInTheDocument();
    },
  );
});
