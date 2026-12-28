import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ updated: [] as unknown[] }));

vi.mock("@/hooks/api/knowledge-base", async () => {
  const actual = await vi.importActual<
    typeof import("@/hooks/api/knowledge-base")
  >("@/hooks/api/knowledge-base");
  return {
    ...actual,
    useKnowledgeItem: () => ({ item: undefined }),
    useUpdateKnowledgeLink: () => ({
      isPending: false,
      mutate: (args: unknown, options: { onSuccess?: () => void }) => {
        api.updated.push(args);
        options.onSuccess?.();
      },
    }),
  };
});

vi.mock(
  "../../knowledge-base-list/components/knowledge-base-list-table",
  () => ({ KnowledgeBaseActions: () => <button type="button">⋯</button> }),
);

import { KnowledgeGeneralSection } from "./knowledge-general-section";

const sheet = (metadata: Record<string, unknown> = {}) =>
  ({
    id: "item-1",
    knowledgeBaseId: "kb-1",
    type: "URL",
    title: "Bảng giá",
    content: "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjK",
    status: "COMPLETED",
    processedAt: "2026-12-21T03:00:00.000Z",
    createdAt: "2026-12-20T00:00:00.000Z",
    deleted: false,
    metadata: {
      link: { provider: "google_sheets", parts: [], rows: 214 },
      linkCheckedAt: new Date().toISOString(),
      ...metadata,
    },
  }) as unknown as KnowledgeItemResponseDto;

const renderSection = (item: KnowledgeItemResponseDto) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <KnowledgeGeneralSection item={item} />
      </TooltipProvider>
    </QueryClientProvider>,
  );

describe("KnowledgeGeneralSection, shared file", () => {
  beforeEach(() => {
    api.updated = [];
  });

  it("says when the file was last updated and updates it on demand", () => {
    renderSection(sheet());

    expect(screen.getByText(/^Updated at /)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Update now/ }));
    expect(api.updated).toEqual([{ knowledgeBaseId: "kb-1", id: "item-1" }]);
  });

  it("warns when the last update failed and offers Try again", async () => {
    renderSection(
      sheet({
        linkError:
          "This file is not shared publicly. Share it so anyone with the link can view, then process it again.",
      }),
    );

    const alert = screen.getByTestId("link-source-alert-warning");
    expect(alert).toHaveTextContent("The file is no longer shared publicly");
    expect(alert).toHaveTextContent(/still uses the copy from/);
    expect(
      screen.queryByRole("button", { name: /Update now/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    await waitFor(() => expect(api.updated).toHaveLength(1));
  });

  it("is a plain heading for a website", () => {
    renderSection({
      ...sheet(),
      metadata: { pageTitle: "Menu" },
    } as KnowledgeItemResponseDto);

    expect(screen.getByText("Bảng giá")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Update now/ }),
    ).not.toBeInTheDocument();
  });
});
