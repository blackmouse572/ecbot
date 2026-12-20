import { TooltipProvider } from "@medusajs/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({
    workspace: {
      id: "w1",
      name: "Kunmart",
      slug: "kunmart",
      avatar: undefined,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    isLoading: false,
    isError: false,
  }),
  useDeleteWorkspace: () => ({ mutateAsync: vi.fn(), isPending: false }),
  workspaceQueryKeys: { list: () => ["workspaces"] },
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "kunmart" }),
}));

vi.mock("react-i18next", async () => {
  const actual =
    await vi.importActual<typeof import("react-i18next")>("react-i18next");
  return {
    ...actual,
    useTranslation: () => ({
      t: (key: string) => key,
      i18n: { language: "en" },
    }),
  };
});

import { WorkspaceDetails } from "./workspace-details";

describe("WorkspaceDetails", () => {
  it("sizes the address badge to its text, not to the title above it", () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <MemoryRouter>
            <WorkspaceDetails />
          </MemoryRouter>
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText("/kunmart")).toHaveClass("w-fit");
  });
});
