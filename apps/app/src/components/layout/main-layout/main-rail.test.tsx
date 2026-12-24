import "@/i18n";
import { render, screen, within } from "@testing-library/react";
import { TooltipProvider } from "@medusajs/ui";
import { NavAccessProvider } from "@repo/ui/layout";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { RailNav } from "./main-rail";

vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({
    flags: { customerSources: true, marketing: true },
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "kunmart" } }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ enabled: true }),
}));
vi.mock("@/hooks/api/nav-counts", () => ({
  useNavCounts: () => ({ accountsNeedingAttention: 1, pendingOrders: 0 }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  usePausedConversationsCount: () => 6,
}));

const renderAt = (
  path: string,
  can: (ability: { subject: string }) => boolean = () => true,
) =>
  render(
    <TooltipProvider>
      <NavAccessProvider can={can}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path=":workspaceSlug/*" element={<RailNav />} />
          </Routes>
        </MemoryRouter>
      </NavAccessProvider>
    </TooltipProvider>,
  );

describe("RailNav", () => {
  it("keeps every sidebar page as an icon link, in the sidebar's order", () => {
    renderAt("/kunmart/conversations");

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/kunmart/dashboard",
      "/kunmart/conversations",
      "/kunmart/customers",
      "/kunmart/orders",
      "/kunmart/marketing",
      "/kunmart/chatbot",
      "/kunmart/accounts",
      "/kunmart/activities",
      "/kunmart/settings",
    ]);
    expect(screen.getByRole("button", { name: /search/i })).toBeInTheDocument();
  });

  it("names each link and reads its count", () => {
    renderAt("/kunmart/conversations");

    const conversations = screen.getByRole("link", { name: /conversations/i });
    expect(conversations).toHaveAttribute("aria-current", "page");
    expect(within(conversations).getByText("6")).toBeInTheDocument();
    expect(
      within(screen.getByRole("link", { name: /channels/i })).getByText("1"),
    ).toBeInTheDocument();
  });

  it("marks the section of a sub-page, such as follow-ups under conversations", () => {
    renderAt("/kunmart/followups");

    expect(
      screen.getByRole("link", { name: /conversations/i }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("hides the pages the member cannot open", () => {
    renderAt("/kunmart/conversations", (ability) =>
      ["CONVERSATION", "CUSTOMER"].includes(ability.subject),
    );

    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual([
      "/kunmart/dashboard",
      "/kunmart/conversations",
      "/kunmart/customers",
      "/kunmart/activities",
      "/kunmart/settings",
    ]);
  });
});
