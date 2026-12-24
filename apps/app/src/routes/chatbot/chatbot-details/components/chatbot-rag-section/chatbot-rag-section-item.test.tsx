import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import type { ChatbotKnowledgeItemResponseDto } from "@repo/client";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  KB_STATUS_CONFIG,
  KB_TYPE_CONFIG,
} from "@/routes/knowledge-base/constants";
import { ChatbotRAGSectionItem } from "./chatbot-rag-section-item";

const phone = vi.hoisted(() => ({ on: false }));

vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => phone.on }));

const renderItem = (status: string, extra: Record<string, unknown> = {}) =>
  render(
    <TooltipProvider>
      <ChatbotRAGSectionItem
        item={
          {
            id: "link-1",
            knowledgeItem: {
              id: "item-1",
              type: "TEXT",
              title: "Return policy",
              status,
              ...extra,
            },
          } as unknown as ChatbotKnowledgeItemResponseDto
        }
      />
    </TooltipProvider>,
  );

// The card reads like a row of the Knowledge Base list: same type label and
// status badge, so an item looks the same on both pages.
describe("ChatbotRAGSectionItem", () => {
  beforeEach(() => {
    phone.on = false;
  });

  it("folds Preview and Remove into ⋯ on a phone", () => {
    phone.on = true;
    renderItem("COMPLETED");

    expect(
      screen.queryByRole("button", { name: i18n.t("actions.preview") }),
    ).toBeNull();
    expect(screen.getByText("Return policy")).toBeInTheDocument();
  });

  it("shows Preview and Remove on the row on a computer", () => {
    renderItem("COMPLETED");

    expect(
      screen.getByRole("button", { name: i18n.t("actions.preview") }),
    ).toBeInTheDocument();
  });

  it("labels the type the way the knowledge list does", () => {
    renderItem("COMPLETED");

    expect(screen.getByText(KB_TYPE_CONFIG.TEXT.label)).toBeInTheDocument();
  });

  it("shows a PDF media item with the PDF file icon, like the list", () => {
    const { container } = renderItem("COMPLETED", {
      type: "MEDIA",
      attachment: { mime: "application/pdf" },
    });

    expect(container.querySelector('[data-slot="file-type"]')).toHaveAttribute(
      "data-type",
      "pdf",
    );
  });

  it.each(["COMPLETED", "PROCESSING", "FAILED"])(
    "shows the %s status with the knowledge list's label",
    (status) => {
      renderItem(status);

      expect(
        screen.getByText(KB_STATUS_CONFIG[status].label),
      ).toBeInTheDocument();
    },
  );

  it("says how many other agents share the item", () => {
    renderItem("COMPLETED", { chatbotCount: 3 });

    // On the type line, after the type: "Văn bản · Dùng chung với 2 agent khác".
    expect(
      screen.getByText(
        i18n.t("chatbot.details.capabilities.sharedWith", { count: 2 }),
        { exact: false },
      ),
    ).toBeInTheDocument();
  });

  it("shows no shared badge when only this agent uses the item", () => {
    renderItem("COMPLETED", { chatbotCount: 1 });

    expect(
      screen.queryByText(
        i18n.t("chatbot.details.capabilities.sharedWith", { count: 0 }),
      ),
    ).not.toBeInTheDocument();
  });
});
