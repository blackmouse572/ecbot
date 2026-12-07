import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { CycleCell } from "./cycle-cell";

const renderCell = (group: object) =>
  render(
    <MemoryRouter>
      <TooltipProvider>
        <CycleCell group={{ id: "g1", name: "Serum", ...group } as never} />
      </TooltipProvider>
    </MemoryRouter>,
  );

describe("CycleCell", () => {
  it("says a learned cycle came from Ecbot", () => {
    renderCell({
      repurchaseDays: 32,
      learnedRepurchaseDays: 32,
      defaultRepurchaseDays: 30,
    });
    expect(screen.getByText("32 days")).toBeInTheDocument();
    expect(screen.getByText("Ecbot learned")).toBeInTheDocument();
  });

  it("says a cycle the shop set is theirs, and links to edit it", () => {
    renderCell({
      repurchaseDays: 45,
      learnedRepurchaseDays: null,
      defaultRepurchaseDays: 45,
    });
    expect(screen.getByText("You set")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/g1/edit");
  });

  it("asks for a cycle when there is none", () => {
    renderCell({
      repurchaseDays: null,
      learnedRepurchaseDays: null,
      defaultRepurchaseDays: null,
    });
    expect(
      screen.getByRole("link", { name: "None yet, set a cycle" }),
    ).toHaveAttribute("href", "/g1/edit");
  });
});
