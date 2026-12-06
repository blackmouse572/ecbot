import "@/i18n";
import i18n from "@/i18n";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const current = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("@/hooks/api/mcp-connect", () => ({
  useMcpWorkspaces: () => ({
    isLoading: false,
    isError: false,
    data: [
      {
        id: "w1",
        name: "Lumi Shop",
        slug: "lumi-shop",
        avatar: "https://cdn.test/shop.png",
        isOwner: true,
        role: null,
        canConnect: true,
      },
      {
        id: "w2",
        name: "Lumi Spa",
        slug: "lumi-spa",
        avatar: null,
        isOwner: false,
        role: "Marketing",
        canConnect: true,
      },
      {
        id: "w3",
        name: "Test shop",
        slug: "test-shop",
        isOwner: false,
        role: "Sales",
        canConnect: false,
      },
    ],
  }),
  useAllowMcpConnection: () => ({
    mutateAsync: current.mutateAsync,
    isPending: false,
  }),
}));
vi.mock("@/hooks/api/users", () => ({
  useMe: () => ({
    user: {
      name: "Ngọc Anh",
      email: "ngocanh@lumishop.vn",
      avatar: "https://cdn.test/me.png",
    },
  }),
}));
vi.mock("@/hooks/api/auth", () => ({ useLogout: () => current.logout }));
vi.mock("@/modules/workspace", () => ({
  useLastWorkspaceSlug: () => "lumi-spa",
}));

// Radix only mounts the avatar image after it loads, which never happens in
// jsdom; render the src directly so the test can assert it.
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");

  return {
    ...actual,
    Avatar: ({ src, fallback }: { src?: string; fallback?: string }) =>
      src ? <img src={src} alt="" /> : <span>{fallback}</span>,
  };
});

import { McpConnect } from "./mcp-connect";

const assign = vi.fn();
Object.defineProperty(window, "location", {
  value: { ...window.location, assign },
  writable: true,
});

const renderPage = (
  query = "handle=H1&client=Claude%20Code&redirect=localhost&local=1",
) =>
  render(
    <MemoryRouter initialEntries={[`/mcp/connect?${query}`]}>
      <Routes>
        <Route path="/mcp/connect" element={<McpConnect />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(async () => {
  await i18n.changeLanguage("vi");
  assign.mockReset();
  current.mutateAsync.mockReset();
  current.logout.mockReset();
});

describe("McpConnect", () => {
  it("names the assistant and lists only workspaces the user can connect", () => {
    renderPage();

    expect(screen.getByText("Claude Code muốn kết nối với Ecbot")).toBeTruthy();
    expect(screen.getByText("Lumi Shop")).toBeTruthy();
    expect(screen.getByText("Lumi Spa")).toBeTruthy();
    expect(screen.queryByText("Test shop")).toBeNull();
    expect(screen.getByText("Đã chọn 1")).toBeTruthy();
  });

  it("allows the ticked workspaces and hands the code back to the MCP server", async () => {
    current.mutateAsync.mockResolvedValue("CODE");
    renderPage();

    await userEvent.click(screen.getByText("Lumi Shop"));
    await userEvent.click(screen.getByRole("button", { name: "Cho phép" }));

    expect(current.mutateAsync).toHaveBeenCalledWith({
      handle: "H1",
      clientName: "Claude Code",
      workspaceIds: ["w2", "w1"],
    });
    expect(assign).toHaveBeenCalledWith(
      "https://mcp.ecbot.dev/authorize/complete?handle=H1&code=CODE",
    );
  });

  it("tells the MCP server the user declined", async () => {
    renderPage();

    await userEvent.click(screen.getByRole("button", { name: "Hủy" }));

    expect(assign).toHaveBeenCalledWith(
      "https://mcp.ecbot.dev/authorize/complete?handle=H1&denied=1",
    );
    expect(current.mutateAsync).not.toHaveBeenCalled();
  });

  it("names where access goes for an assistant that is not on this computer", () => {
    renderPage("handle=H1&client=Cursor&redirect=cursor.com");

    expect(
      screen.getByText(/Quyền truy cập sẽ được gửi tới cursor.com/),
    ).toBeTruthy();
  });

  it("asks to connect again when the link has no handle", () => {
    renderPage("client=Codex");

    expect(screen.getByText(/Liên kết này không đầy đủ/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cho phép" })).toBeNull();
  });

  it("shows an avatar for you and for each workspace", () => {
    const { container } = renderPage();
    const sources = [...container.querySelectorAll("img")].map((img) =>
      img.getAttribute("src"),
    );

    expect(sources).toContain("https://cdn.test/shop.png");
    expect(sources).toContain("https://cdn.test/me.png");
    // Lumi Spa has no avatar, so it falls back to its initials.
    expect(screen.getByText("LU")).toBeTruthy();
  });
});
