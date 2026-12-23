import "@/i18n";
import type { WorkspaceAnalytics } from "@/hooks/api/workspace-analytics";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TodayNumbers } from "./today-numbers";

const days = ["17", "18", "19", "20", "21", "22", "23"].map(
  (d) => `2026-12-${d}`,
);
const data: WorkspaceAnalytics = {
  conversion: {
    generatedAt: "",
    conversionRate: { current: 0, previous: 0 },
    byChannel: [],
    medianHoursToOrder: 0,
    daily: days.map((day, i) => ({
      day,
      newCustomers: [1, 2, 3, 2, 1, 3, 4][i],
      orders: [0, 1, 0, 2, 1, 1, 2][i],
    })),
  },
  bot: {
    generatedAt: "",
    handoffRate: { current: 0, previous: 0 },
    reasons: [],
    byChatbot: [],
    byChatbotPrevious: [],
    daily: days.map((day, i) => ({
      day,
      botResolved: [9, 10, 8, 11, 14, 15, 12][i],
      handedOver: [1, 2, 1, 2, 2, 2, 3][i],
    })),
  },
};

const card = (label: string) =>
  screen.getByText(label).closest("[data-today-number]") as HTMLElement;

describe("TodayNumbers", () => {
  it("shows today's four numbers against yesterday", () => {
    render(
      <TodayNumbers
        data={data}
        tabs={["conversion", "bot"]}
        isLoading={false}
      />,
    );

    expect(
      [...document.querySelectorAll("[data-today-number] h3")].map(
        (h) => h.textContent,
      ),
    ).toEqual([
      "New customers",
      "Handled by the bot",
      "Passed to you",
      "New orders",
    ]);
    const customers = card("New customers");
    expect(customers.textContent).toContain("4");
    expect(customers.textContent).toContain("Yesterday: 3");
    expect(customers.textContent).toContain("1 more than yesterday");
    expect(card("Handled by the bot").textContent).toContain(
      "3 fewer than yesterday",
    );
  });

  it("says what share of today's chats the bot handled alone", () => {
    render(
      <TodayNumbers
        data={data}
        tabs={["conversion", "bot"]}
        isLoading={false}
      />,
    );
    expect(screen.getByText("80% of today's chats")).toBeTruthy();
  });

  it("draws the last seven days under each number", () => {
    render(
      <TodayNumbers
        data={data}
        tabs={["conversion", "bot"]}
        isLoading={false}
      />,
    );
    const path = card("New orders").querySelector("[data-sparkline] path");
    expect(path?.getAttribute("d")).toMatch(/^M/);
  });

  it("draws no line for a week with nothing in it", () => {
    const quiet: WorkspaceAnalytics = {
      ...data,
      conversion: {
        ...data.conversion!,
        daily: days.map((day) => ({ day, newCustomers: 0, orders: 0 })),
      },
    };
    render(
      <TodayNumbers
        data={quiet}
        tabs={["conversion", "bot"]}
        isLoading={false}
      />,
    );
    expect(card("New orders").querySelector("[data-sparkline]")).toBeNull();
    expect(
      card("Handled by the bot").querySelector("[data-sparkline]"),
    ).not.toBeNull();
  });

  it("shows only the numbers the member may see", () => {
    render(
      <TodayNumbers data={data} tabs={["conversion"]} isLoading={false} />,
    );
    expect(screen.queryByText("Handled by the bot")).toBeNull();
    expect(screen.getByText("New orders")).toBeTruthy();
  });

  it("keeps each card's place while loading", () => {
    const { container } = render(
      <TodayNumbers data={{}} tabs={["conversion", "bot"]} isLoading />,
    );
    expect(container.querySelectorAll("[data-today-number]")).toHaveLength(4);
    expect(screen.queryByText(/Yesterday/)).toBeNull();
  });
});
