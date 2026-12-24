import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

import { HandoffBriefCard } from "./handoff-brief-card";

const brief = {
  needs: "Change order HX-4821 to 3 bunches",
  given: "",
  promised: "Staff will reply between 8:00 and 21:00",
  unanswered: ["Can you add a card?", "Is shipping cheaper if I pay first?"],
  writtenAt: "2026-12-14T07:03:00.000Z",
  untilAt: "2026-12-14T07:02:00.000Z",
};

describe("HandoffBriefCard", () => {
  it("shows the parts the AI found and numbers the open questions", () => {
    render(
      <HandoffBriefCard
        brief={brief}
        handoffAt="2026-12-14T06:58:00.000Z"
        reasonLabel="Bot promised staff help"
      />,
    );

    expect(screen.getByText(brief.needs)).toBeInTheDocument();
    expect(screen.getByText(brief.promised)).toBeInTheDocument();
    expect(screen.getByText("Can you add a card?")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText(/Bot promised staff help/)).toBeInTheDocument();
  });

  it("leaves out an empty part", () => {
    render(
      <HandoffBriefCard brief={brief} handoffAt="2026-12-14T06:58:00.000Z" />,
    );

    expect(
      screen.queryByText("conversations.handoffBrief.given"),
    ).not.toBeInTheDocument();
  });

  it("marks the header with a blue dither from its top-right corner", () => {
    const { container } = render(
      <HandoffBriefCard brief={brief} handoffAt="2026-12-14T06:58:00.000Z" />,
    );

    const header = container.querySelector("header")!;
    expect(header.className).toContain("isolate");
    const dither = header.querySelector('[aria-hidden="true"]')!;
    expect(dither.className).toContain("text-ui-fg-interactive");
    expect(dither.querySelector("ellipse")?.getAttribute("rx")).toBe("200");
  });
});
