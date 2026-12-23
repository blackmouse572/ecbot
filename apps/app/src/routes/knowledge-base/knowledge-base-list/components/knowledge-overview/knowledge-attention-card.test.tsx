import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const process = vi.fn();
vi.mock("@/hooks/api/knowledge-base", () => ({
  useProcessKnowledgeItem: () => ({ mutate: process, isPending: false }),
}));

import { KnowledgeAttentionCard } from "./knowledge-attention-card";

type Item = Parameters<typeof KnowledgeAttentionCard>[0]["items"][number];

const failed = (id: string, title: string): Item =>
  ({
    id,
    title,
    type: "FILE",
    status: "FAILED",
    knowledgeBaseId: "kb-1",
    errorMessage: "boom",
    attachment: { mime: "application/pdf" },
  }) as unknown as Item;

const renderCard = (items: Item[], count = items.length) =>
  render(
    <MemoryRouter>
      <TooltipProvider>
        <KnowledgeAttentionCard
          knowledgeBaseId="kb-1"
          items={items}
          count={count}
        />
      </TooltipProvider>
    </MemoryRouter>,
  );

describe("KnowledgeAttentionCard", () => {
  it("lists each item the agent couldn't learn, with the reason and a retry", () => {
    const { container } = renderCard([failed("i1", "Catalogue Tết.pdf")]);

    expect(screen.getByText("Needs you")).toBeInTheDocument();
    expect(screen.getByText("Catalogue Tết.pdf")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Re-process" }));
    expect(process).toHaveBeenCalledWith(
      { knowledgeBaseId: "kb-1", id: "i1" },
      expect.anything(),
    );
    expect(container.querySelector('[aria-hidden="true"].-z-10')).toHaveClass(
      "text-ui-tag-red-icon",
    );
  });

  it("links to every failed item once there are more than it shows", () => {
    renderCard([failed("i1", "A"), failed("i2", "B"), failed("i3", "C")], 5);

    expect(screen.getByRole("link", { name: "See all" })).toHaveAttribute(
      "href",
      "/?status=FAILED",
    );
  });

  it("draws nothing when every item was learned", () => {
    renderCard([], 0);

    expect(screen.queryByText("Needs you")).toBeNull();
  });
});
