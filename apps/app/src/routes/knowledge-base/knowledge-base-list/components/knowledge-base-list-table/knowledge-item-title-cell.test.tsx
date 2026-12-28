import { render, screen } from "@testing-library/react";
import { TooltipProvider } from "@medusajs/ui";
import { describe, expect, it } from "vitest";
import { KnowledgeItemTitleCell } from "./knowledge-item-title-cell";

describe("KnowledgeItemTitleCell", () => {
  it("puts a failed item's reason under its title", () => {
    render(
      <TooltipProvider>
        <KnowledgeItemTitleCell
          title="Catalogue Tết.pdf"
          type="FILE"
          reason="Workspace ran out of AI tokens."
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("Catalogue Tết.pdf")).toBeInTheDocument();
    expect(screen.getByText("Workspace ran out of AI tokens.")).toHaveClass(
      "text-ui-fg-error",
    );
  });
});

describe("KnowledgeItemTitleCell, shared file", () => {
  it("shows the app logo and a failed update in orange", () => {
    render(
      <TooltipProvider>
        <KnowledgeItemTitleCell
          title="Bảng giá"
          type="URL"
          provider="google_sheets"
          warning="Không cập nhật được: file chưa chia sẻ"
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("Bảng giá")).toBeInTheDocument();
    expect(
      screen.getByText("Không cập nhật được: file chưa chia sẻ"),
    ).toHaveClass("text-ui-tag-orange-text");
  });
});
