import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { WorkspaceDetails } from "./workspace-details";

vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({
    workspace: {
      id: "w1",
      name: "Lumi Coffee & Bakery",
      slug: "lumi-coffee",
      avatar: "https://example.com/lumi.png",
      createdAt: "2026-11-08T03:00:00.000Z",
    },
    isLoading: false,
    isError: false,
  }),
  useDeleteWorkspace: () => ({ mutateAsync: vi.fn(), isPending: false }),
  workspaceQueryKeys: { list: () => ["workspace", "list"] },
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi-coffee" }),
}));

vi.mock("./components/order-settings-card", () => ({
  OrderSettingsCard: () => null,
}));

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <WorkspaceDetails />
      </MemoryRouter>
    </QueryClientProvider>,
  );

// Doop 10a: the name, address and start date show once, on top.
describe("WorkspaceDetails", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("names the workspace once, with its address and start date", () => {
    renderPage();

    expect(screen.getAllByText("Lumi Coffee & Bakery")).toHaveLength(1);
    expect(screen.getAllByText(/lumi-coffee/)).toHaveLength(1);
    expect(screen.getByText(/^Tạo ngày /)).toBeInTheDocument();
    expect(screen.queryByText("Ảnh đại diện")).not.toBeInTheDocument();
  });

  it("calls the danger zone what it does", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { name: "Xóa workspace" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Xóa workspace" }),
    ).toBeInTheDocument();
  });

  // 10i: on a phone, Chỉnh sửa is a pencil on the header card, so the card
  // keeps one row.
  it("shows Chỉnh sửa as a pencil on a phone", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    renderPage();

    const edit = screen.getByRole("link", { name: "Chỉnh sửa" });
    expect(edit).toHaveAttribute(
      "href",
      "/lumi-coffee/settings/workspace/edit",
    );
    expect(edit).not.toHaveTextContent("Chỉnh sửa");
  });

  afterEach(() => vi.unstubAllGlobals());
});
