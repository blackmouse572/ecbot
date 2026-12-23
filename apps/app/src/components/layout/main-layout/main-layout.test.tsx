import "@/i18n";
import { render, screen } from "@testing-library/react";
import { NavAccessProvider } from "@repo/ui/layout";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { MainNav, UtilitySection } from "./main-layout";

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
  useNavCounts: () => ({ accountsNeedingAttention: 0, pendingOrders: 0 }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  usePausedConversationsCount: () => 0,
}));

const renderAt = (path: string, ui: React.ReactNode) =>
  render(
    <NavAccessProvider can={() => true}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path=":workspaceSlug/*" element={ui} />
        </Routes>
      </MemoryRouter>
    </NavAccessProvider>,
  );

// Links on screen: folded sub-items stay mounted but inert.
const shownLinks = () =>
  screen
    .getAllByRole("link")
    .filter((link) => !link.closest("[inert]"))
    .map((link) => link.textContent);

describe("MainNav", () => {
  it("lists the daily pages first, then Agent and Kênh under Thiết lập", () => {
    renderAt("/kunmart/dashboard", <MainNav />);

    expect(shownLinks()).toEqual([
      "Today",
      "Conversations",
      "Customers",
      "Orders",
      "MarketingNew",
      "Agents",
      "Channels",
    ]);
    expect(screen.getByText("Setup")).toBeInTheDocument();
    expect(screen.queryByText("Recent agents")).not.toBeInTheDocument();
  });

  it("opens a section's sub-pages while one of its pages is open", () => {
    renderAt("/kunmart/customers", <MainNav />);

    expect(shownLinks()).toEqual(
      expect.arrayContaining(["Customer tags", "Duplicates"]),
    );
    expect(shownLinks()).not.toContain("Follow-ups");
  });
});

describe("UtilitySection", () => {
  it("links every member to workspace settings under Activity", () => {
    renderAt("/kunmart/chatbot", <UtilitySection />);

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Activity",
      "Workspace settings",
    ]);
    expect(links[1]).toHaveAttribute("href", "/kunmart/settings");
  });
});
