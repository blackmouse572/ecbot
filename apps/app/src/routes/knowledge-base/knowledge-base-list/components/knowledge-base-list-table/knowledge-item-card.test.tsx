import { fireEvent, render, screen } from "@testing-library/react";
import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

const process = vi.fn();
vi.mock("@/hooks/api/knowledge-base", () => ({
  useProcessKnowledgeItem: () => ({ mutate: process, isPending: false }),
}));

import { KnowledgeItemCard } from "./knowledge-item-card";

type Item = Parameters<typeof KnowledgeItemCard>[0]["item"];

const item = (patch: Partial<Item> = {}): Item =>
  ({
    id: "item-1",
    knowledgeBaseId: "kb-1",
    title: "Giờ mở cửa và địa chỉ",
    type: "TEXT",
    status: "COMPLETED",
    chatbotCount: 2,
    tags: ["Cửa hàng"],
    createdAt: "2026-12-01T03:00:00.000Z",
    updatedAt: null,
    ...patch,
  }) as unknown as Item;

const renderCard = (value: Item) =>
  render(
    <MemoryRouter>
      <TooltipProvider>
        <KnowledgeItemCard item={value} />
      </TooltipProvider>
    </MemoryRouter>,
  );

describe("KnowledgeItemCard", () => {
  it("shows the title, status, agents and tags on one card", () => {
    renderCard(item());

    expect(screen.getByText("Giờ mở cửa và địa chỉ")).toBeInTheDocument();
    expect(screen.getByText("Learned")).toBeInTheDocument();
    expect(screen.getByText(/2 agents/)).toBeInTheDocument();
    expect(screen.getByText("Cửa hàng")).toBeInTheDocument();
  });

  it("says when no agent uses the item", () => {
    renderCard(item({ chatbotCount: 0 }));

    expect(screen.getByText(/Not used/)).toBeInTheDocument();
  });

  it("puts the reason, the retry and a red dither on a failed item", () => {
    const { container } = renderCard(
      item({ status: "FAILED", errorMessage: "boom" }),
    );

    expect(screen.getByText("Couldn't learn")).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"].-z-10')).not.toBe(
      null,
    );

    const retry = screen.getByRole("button", { name: /Re-process/ });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    fireEvent(retry, click);

    // The card is a link to the item; the button only retries.
    expect(click.defaultPrevented).toBe(true);
    expect(process).toHaveBeenCalledWith(
      { knowledgeBaseId: "kb-1", id: "item-1" },
      expect.anything(),
    );
  });
});
