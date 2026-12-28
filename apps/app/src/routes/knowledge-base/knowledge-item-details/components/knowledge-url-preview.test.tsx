import "@/i18n";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KnowledgeUrlPreview } from "./knowledge-url-preview";

const urlItem = (
  overrides: Partial<KnowledgeItemResponseDto> = {},
): KnowledgeItemResponseDto =>
  ({
    id: "item-1",
    knowledgeBaseId: "kb-1",
    type: "URL",
    title: "YODY",
    content: "https://yody.vn/",
    status: "COMPLETED",
    createdAt: "2026-10-20T00:00:00.000Z",
    updatedAt: "2026-10-20T00:00:00.000Z",
    deleted: false,
    metadata: {
      maxPages: 10,
      chunkCount: 12,
      pagesCrawled: 8,
      pageTitle: "YODY - Look Good - Feel Good",
      preview: "# Áo Phao Nữ\n399.200đ",
    },
    ...overrides,
  }) as KnowledgeItemResponseDto;

describe("KnowledgeUrlPreview", () => {
  it("shows the page, what was read and how much", () => {
    render(<KnowledgeUrlPreview item={urlItem()} />);

    expect(screen.getByText("https://yody.vn/")).toBeInTheDocument();
    expect(
      screen.getByText("YODY - Look Good - Feel Good"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The agent read 8 pages and learned them as 12 sections.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Áo Phao Nữ/)).toBeInTheDocument();
  });

  it("says the page is not read yet until processing completes", () => {
    render(
      <KnowledgeUrlPreview
        item={urlItem({ status: "PROCESSING", metadata: { maxPages: 10 } })}
      />,
    );

    expect(
      screen.getByText(
        "Not read yet. The agent can use this website once processing completes.",
      ),
    ).toBeInTheDocument();
  });
});

describe("KnowledgeUrlPreview, shared file", () => {
  it("shows each tab with its rows and what the agent learned", () => {
    render(
      <KnowledgeUrlPreview
        item={urlItem({
          content: "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjK",
          metadata: {
            chunkCount: 18,
            preview: "Tên: Áo thun basic | Giá: 150.000đ",
            link: {
              provider: "google_sheets",
              title: "Bảng giá",
              parts: [
                { name: "Áo", rows: 120 },
                { name: "Quần", rows: 94 },
              ],
              rows: 214,
            },
          },
        })}
      />,
    );

    expect(screen.getByText("Áo · 120")).toBeInTheDocument();
    expect(
      screen.getByText(
        "The agent learned 214 rows in 2 sheets as 18 sections.",
      ),
    ).toBeInTheDocument();
  });

  it("counts an Airtable view in rows", () => {
    render(
      <KnowledgeUrlPreview
        item={urlItem({
          content: "https://airtable.com/appLumiShop000001/shrLumiMenu000001",
          metadata: {
            chunkCount: 3,
            link: {
              provider: "airtable",
              title: "Sản phẩm",
              parts: [{ name: "Sản phẩm", rows: 40 }],
              rows: 40,
              words: 900,
            },
          },
        })}
      />,
    );

    expect(
      screen.getByText("The agent learned 40 rows as 3 sections."),
    ).toBeInTheDocument();
  });
});
