import "@/i18n";
import { render, screen, within } from "@testing-library/react";
import { NavAccessProvider } from "@repo/ui/layout";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { MorePage } from "./more-page";

vi.mock("@/components/layout/main-layout/use-core-routes", () => ({
  useCoreRoutes: () => [
    {
      label: "Conversations",
      to: "/lumi/conversations",
      items: [{ label: "Follow-ups", to: "/lumi/followups" }],
    },
    {
      label: "Customers",
      to: "/lumi/customers",
      items: [
        { label: "Customer tags", to: "/lumi/customer-tags" },
        {
          label: "Duplicates",
          to: "/lumi/customers/suggestions",
          ability: { action: "manage", subject: "CUSTOMER" },
        },
      ],
    },
    {
      label: "Orders",
      to: "/lumi/orders",
      items: [{ label: "Product groups", to: "/lumi/product-groups" }],
    },
  ],
}));
vi.mock("@/components/layout/main-layout/use-marketing-routes", () => ({
  useMarketingRoutes: () => [
    {
      label: "Marketing",
      to: "/lumi/marketing",
      ability: { action: "read", subject: "MARKETING" },
    },
  ],
}));
vi.mock("@/components/layout/main-layout/use-setup-routes", () => ({
  useSetupRoutes: () => [
    { label: "Agents", to: "/lumi/chatbot" },
    { label: "Channels", to: "/lumi/accounts" },
  ],
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { id: "w1", slug: "lumi", name: "Lumi" } }),
  useWorkspaceList: () => ({ workspaces: [] }),
}));
vi.mock("@/components/layout/workspace-switcher", () => ({
  WorkspaceSwitcher: () => <div>workspace switcher</div>,
}));
vi.mock("@/components/layout/user-menu", () => ({
  UserMenu: () => <div>user menu</div>,
}));
vi.mock(
  "@/routes/dashboard/components/getting-started-nav/getting-started-nav",
  () => ({ GettingStartedNav: () => null }),
);

const renderPage = (can = () => true) =>
  render(
    <HelmetProvider>
      <NavAccessProvider can={can}>
        <MemoryRouter initialEntries={["/lumi/more"]}>
          <Routes>
            <Route path=":workspaceSlug/more" element={<MorePage />} />
          </Routes>
        </MemoryRouter>
      </NavAccessProvider>
    </HelmetProvider>,
  );

const hrefs = (group: HTMLElement) =>
  within(group)
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"));

describe("MorePage", () => {
  it("lists every page the phone tabs leave out, grouped as in the sidebar", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "More" })).toBeInTheDocument();
    const groups = screen.getAllByRole("list");
    expect(groups.map(hrefs)).toEqual([
      ["/lumi/orders", "/lumi/product-groups", "/lumi/marketing"],
      ["/lumi/followups"],
      ["/lumi/customer-tags", "/lumi/customers/suggestions"],
      ["/lumi/chatbot", "/lumi/accounts"],
      ["/lumi/activities", "/lumi/settings"],
    ]);
    expect(screen.getByText("Setup")).toBeInTheDocument();
    expect(screen.getByText("workspace switcher")).toBeInTheDocument();
    expect(screen.getByText("user menu")).toBeInTheDocument();
  });

  it("names a tab's sub-pages after their tab", () => {
    renderPage();

    const followups = screen.getByRole("list", { name: "Conversations" });
    expect(hrefs(followups)).toEqual(["/lumi/followups"]);
  });

  it("leaves out the pages a member may not open", () => {
    renderPage(
      ((ability: { subject: string }) =>
        !["MARKETING", "CUSTOMER"].includes(ability.subject)) as () => boolean,
    );

    expect(screen.queryByRole("link", { name: /Marketing/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Duplicates/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: /Customer tags/ }),
    ).toBeInTheDocument();
  });
});
