import "@/i18n";
import { mockWorkspaceAnalytics } from "@/hooks/api/workspace-analytics.mock";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AnalyticsKpis } from "./analytics-kpis";

const data = mockWorkspaceAnalytics("30d");

describe("AnalyticsKpis", () => {
  it("shows only the numbers of tabs the member may see", () => {
    render(<AnalyticsKpis data={data} tabs={["bot"]} isLoading={false} />);
    expect(screen.getByText("Handoff rate")).toBeTruthy();
    expect(screen.queryByText("Conversion rate")).toBeNull();
  });

  it("drops a number whose section did not load", () => {
    render(
      <AnalyticsKpis
        data={{ bot: data.bot }}
        tabs={["conversion", "bot"]}
        isLoading={false}
      />,
    );
    expect(screen.getByText("Handoff rate")).toBeTruthy();
    expect(screen.queryByText("Conversion rate")).toBeNull();
  });

  it("shows each rate as a ring with its value and last period's", () => {
    render(
      <AnalyticsKpis
        data={data}
        tabs={["conversion", "marketing", "bot"]}
        isLoading={false}
      />,
    );
    const card = screen
      .getByText("Conversion rate")
      .closest("[data-rate-card]") as HTMLElement;
    expect(card.textContent).toContain("18.4%");
    expect(card.textContent).toContain("Previous period: 15.1%");
    const arc = card.querySelector("[data-rate-ring] path");
    expect(arc?.getAttribute("d")).toMatch(/^M/);
    expect(document.querySelectorAll("[data-rate-card]")).toHaveLength(3);
  });

  it("renders nothing when no tab is allowed", () => {
    const { container } = render(
      <AnalyticsKpis data={data} tabs={[]} isLoading={false} />,
    );
    expect(container.innerHTML).toBe("");
  });
});
