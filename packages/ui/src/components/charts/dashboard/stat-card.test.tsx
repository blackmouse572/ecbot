import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatCard } from "./stat-card";

const count = (diff: number) => `${diff > 0 ? "+" : ""}${diff} vs last week`;
const points = (diff: number) => `${diff > 0 ? "+" : ""}${diff} pts`;
const format = (v: number) => String(v);

describe("StatCard", () => {
  it("shows a count's change as the difference, not a percent", () => {
    render(
      <StatCard
        label="Conversations"
        current={842}
        previous={746}
        format={format}
        formatChange={count}
      />,
    );

    expect(screen.getByText("+96 vs last week")).toBeInTheDocument();
  });

  it("shows a rate's change in points, rounded to one decimal", () => {
    render(
      <StatCard
        label="Resolved"
        current={91}
        previous={86.84}
        format={format}
        formatChange={points}
        rate
      />,
    );

    expect(screen.getByText("+4.2 pts")).toBeInTheDocument();
  });

  it("hides a count's change when last period had under 5", () => {
    render(
      <StatCard
        label="Conversations"
        current={19}
        previous={2}
        format={format}
        formatChange={count}
      />,
    );

    expect(screen.queryByText(/vs last week/)).not.toBeInTheDocument();
  });

  it("colours a fall as good news when lower is better", () => {
    render(
      <StatCard
        label="Handed over"
        current={6}
        previous={7.1}
        format={format}
        formatChange={points}
        rate
        lowerIsBetter
      />,
    );

    expect(screen.getByText("-1.1 pts")).toHaveClass("text-ui-tag-green-text");
  });
});
