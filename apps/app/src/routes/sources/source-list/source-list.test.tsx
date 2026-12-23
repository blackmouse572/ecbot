import "@/i18n";
import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// jsdom has no Element.scroll; _DataTable calls it to reset scroll on page change.
Element.prototype.scroll = vi.fn();

const state = vi.hoisted(() => ({
  update: vi.fn(),
  prompt: vi.fn(),
  phone: false,
}));

vi.mock("@medusajs/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@medusajs/ui")>()),
  usePrompt: () => state.prompt,
}));

vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => state.phone,
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/accounts", () => ({
  useAccounts: () => ({ accounts: [] }),
}));

const link = (over: Record<string, unknown>) => ({
  id: "l1",
  name: "Tờ rơi quầy Nguyễn Huệ",
  code: "to-roi",
  kind: "QR",
  status: "ACTIVE",
  url: "https://zalo.me/123?ref=to-roi",
  tagIds: [],
  promisesOffer: false,
  account: { id: "a1", name: "Lumi Zalo", type: "ZALO_OA" },
  createdAt: "2026-11-01T09:00:00.000Z",
  stats: { newCustomers: 24, potentialCustomers: 9, orders: 6 },
  ...over,
});

vi.mock("@/hooks/api/tracked-links", () => ({
  useUpdateTrackedLink: (_workspace: string, id: string) => ({
    mutateAsync: (body: unknown) => state.update(id, body),
  }),
  useDeleteTrackedLink: () => ({ mutateAsync: vi.fn() }),
  useTrackedLinks: () => ({
    links: [
      link({}),
      link({
        id: "l2",
        name: "Tờ rơi Tết 2025",
        status: "STOPPED",
        stats: { newCustomers: 0, potentialCustomers: 0, orders: 0 },
      }),
    ],
    count: 2,
    isLoading: false,
    isError: false,
  }),
}));

import { SourceList } from "./source-list";

const renderIt = () =>
  render(
    <HelmetProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={["/lumi/sources"]}>
          <Routes>
            <Route path="/:workspaceSlug/sources" element={<SourceList />} />
          </Routes>
        </MemoryRouter>
      </TooltipProvider>
    </HelmetProvider>,
  );

describe("SourceList", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  beforeEach(() => {
    state.phone = false;
    state.update.mockReset().mockResolvedValue({});
    state.prompt.mockReset().mockResolvedValue(true);
  });

  it("stops a source from its switch, without asking", async () => {
    renderIt();

    fireEvent.click(screen.getByRole("switch", { name: "Đang dùng" }));

    await waitFor(() =>
      expect(state.update).toHaveBeenCalledWith("l1", { status: "STOPPED" }),
    );
    expect(state.prompt).not.toHaveBeenCalled();
  });

  it("uses a stopped source again from its switch", async () => {
    renderIt();

    fireEvent.click(screen.getByRole("switch", { name: "Đã dừng" }));

    await waitFor(() =>
      expect(state.update).toHaveBeenCalledWith("l2", { status: "ACTIVE" }),
    );
  });

  it("shows a card per source on a phone", () => {
    state.phone = true;
    renderIt();

    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("Mã QR · Zalo")).toBeTruthy();
    expect(screen.getByText("24 khách mới · 9 tiềm năng · 6 đơn")).toBeTruthy();
    // No customers yet: one line instead of the numbers and the bar.
    expect(screen.getByText("Chưa có khách")).toBeTruthy();
    expect(screen.getByText("Mã QR · Zalo · Đã dừng")).toBeTruthy();
    // Only a source in use can be shared.
    expect(screen.getAllByRole("button", { name: "Chia sẻ" })).toHaveLength(1);
    expect(screen.getAllByRole("switch")).toHaveLength(2);
  });
});
