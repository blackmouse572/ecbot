import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("./knowledge-send-switch", () => ({ KnowledgeSendSwitch: () => null }));

import { KnowledgeMetadataSection } from "./knowledge-metadata-section";

const sheet = (metadata: Record<string, unknown> = {}) =>
  ({
    id: "item-1",
    knowledgeBaseId: "kb-1",
    type: "URL",
    title: "Bảng giá",
    content: "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjK",
    status: "COMPLETED",
    createdAt: "2026-12-20T00:00:00.000Z",
    deleted: false,
    metadata: {
      link: {
        provider: "google_sheets",
        parts: [{ name: "Áo", rows: 120 }],
        rows: 120,
      },
      linkCheckedAt: "2026-12-28T06:40:00.000Z",
      ...metadata,
    },
  }) as unknown as KnowledgeItemResponseDto;

const renderSection = (item: KnowledgeItemResponseDto) =>
  render(
    <TooltipProvider>
      <KnowledgeMetadataSection item={item} />
    </TooltipProvider>,
  );

describe("KnowledgeMetadataSection, shared file", () => {
  it("names the source and the next weekly update", () => {
    renderSection(sheet());

    expect(
      screen.getByText("Google Sheets · 1 sheet, 120 rows"),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Every week, next on /)).toBeInTheDocument();
  });

  it("shows Paused once updates stopped after failing", () => {
    renderSection(sheet({ linkPaused: true }));

    expect(screen.getByText("Paused")).toBeInTheDocument();
    expect(screen.queryByText(/^Every week/)).not.toBeInTheDocument();
  });
});
