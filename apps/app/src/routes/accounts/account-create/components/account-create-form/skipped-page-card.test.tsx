import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SkippedPageCard } from "./skipped-page-card";

const renderCard = (page: Parameters<typeof SkippedPageCard>[0]["page"]) =>
  render(
    <TooltipProvider>
      <SkippedPageCard page={page} />
    </TooltipProvider>,
  );

describe("SkippedPageCard", () => {
  it("says the plan is full for a Page skipped by the channel limit", () => {
    renderCard({
      externalId: "p-2",
      name: "Second Page",
      type: "FACEBOOK_PAGE",
      reason: "PLAN_LIMIT",
    });
    expect(
      screen.getByText("Your plan has no channels left."),
    ).toBeInTheDocument();
  });

  it("names the workspace that has a Page linked elsewhere", () => {
    renderCard({
      externalId: "p-1",
      name: "Taken Page",
      type: "FACEBOOK_PAGE",
      workspace: { name: "Other Shop" },
    });
    expect(screen.queryByText("Your plan has no channels left.")).toBeNull();
    expect(screen.getByText(/Other Shop/)).toBeInTheDocument();
  });
});
