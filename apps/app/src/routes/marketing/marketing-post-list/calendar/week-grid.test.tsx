import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WeekGrid } from "./week-grid";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/hooks/use-date", () => ({
  useDate: () => ({ formatDate: () => "day" }),
}));
vi.mock("./week-slot", () => ({ WeekSlot: () => null }));

describe("WeekGrid", () => {
  it("scrolls with an overlay bar, so the columns stay under their day", () => {
    render(
      <WeekGrid
        days={[new Date("2026-12-28T00:00")]}
        byDay={new Map()}
        occasions={new Map()}
        now={new Date("2026-12-28T09:00")}
        enter={null}
        settledId={null}
        onCompose={vi.fn()}
      />,
    );

    expect(
      screen.getByText("07:00").closest('[data-slot="scroll-area-viewport"]'),
    ).not.toBeNull();
  });
});
