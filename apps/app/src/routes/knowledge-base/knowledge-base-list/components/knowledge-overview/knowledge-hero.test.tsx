import { render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { KnowledgeHero } from "./knowledge-hero";

const renderHero = (
  counts: {
    total: number;
    done: number;
    processing: number;
    failed: number;
  },
  isLoading = false,
) =>
  render(
    <MemoryRouter>
      <KnowledgeHero
        knowledgeBaseId="kb-1"
        counts={counts}
        isLoading={isLoading}
      />
    </MemoryRouter>,
  );

describe("KnowledgeHero", () => {
  // Review on #923: zeros while the counts load must not read as empty.
  it("says nothing about an empty knowledge base while counts load", () => {
    renderHero({ total: 0, done: 0, processing: 0, failed: 0 }, true);

    expect(screen.queryByText("Knowledge base · 0 items")).toBeNull();
    expect(screen.queryByRole("heading")).toBeNull();
  });

  it("says how many items the agent has learned, and what is left", () => {
    renderHero({ total: 10, done: 8, processing: 1, failed: 1 });

    expect(screen.getByText("Knowledge base · 10 items")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Your agent has learned 8 of 10 items",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "1 item is being learned. 1 item couldn't be learned and needs you.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Learned 8")).toBeInTheDocument();
    expect(screen.getByText("Learning 1")).toBeInTheDocument();
    expect(screen.getByText("Couldn't learn 1")).toBeInTheDocument();
  });

  it("leaves the summary out once everything is learned", () => {
    renderHero({ total: 3, done: 3, processing: 0, failed: 0 });

    expect(screen.queryByText(/being learned|needs you/)).toBeNull();
    expect(screen.queryByText(/^Learning/)).toBeNull();
  });

  it("opens the add form on the right type from each tile", () => {
    renderHero({ total: 0, done: 0, processing: 0, failed: 0 });

    expect(
      screen.getByRole("heading", { name: "No knowledge items yet" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "File" })).toHaveAttribute(
      "href",
      "/kb-1/item/create?t=FILE",
    );
    expect(screen.getByRole("link", { name: "Web page" })).toHaveAttribute(
      "href",
      "/kb-1/item/create?t=URL",
    );
    expect(screen.getByRole("link", { name: "Text" })).toHaveAttribute(
      "href",
      "/kb-1/item/create?t=TEXT",
    );
    expect(
      screen.getByRole("link", { name: "Photos to send" }),
    ).toHaveAttribute("href", "/kb-1/item/create?t=MEDIA");
  });

  it("marks the card with a blue dither from its top-right corner", () => {
    const { container } = renderHero({
      total: 10,
      done: 8,
      processing: 1,
      failed: 1,
    });

    const dither = container.querySelector('[aria-hidden="true"].-z-10');
    expect(dither).toHaveClass("text-ui-fg-interactive");
    expect(dither?.querySelector("ellipse")).toHaveAttribute("rx", "300");
  });
});
