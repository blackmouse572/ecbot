import "@/i18n";
import { render, screen } from "@testing-library/react";
import { TooltipProvider } from "@medusajs/ui";
import { NavAccessProvider } from "@repo/ui/layout";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MobileTabBar } from "./mobile-tab-bar";

const counts = vi.hoisted(() => ({ accountsNeedingAttention: 0 }));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "lumi" } }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ enabled: true }),
}));
vi.mock("@/hooks/api/nav-counts", () => ({
  useNavCounts: () => ({ ...counts, pendingOrders: 0 }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  usePausedConversationsCount: () => 6,
}));

const renderAt = (path: string, can = () => true) => {
  const router = createMemoryRouter(
    [
      {
        path: ":workspaceSlug",
        element: <MobileTabBar />,
        children: [
          { path: "dashboard" },
          { path: "orders" },
          { path: "followups" },
          {
            path: "conversations",
            children: [{ path: ":id", handle: { hideTabBar: true } }],
          },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  return render(
    <TooltipProvider>
      <NavAccessProvider can={can}>
        <RouterProvider router={router} />
      </NavAccessProvider>
    </TooltipProvider>,
  );
};

const tab = (name: string | RegExp) => screen.getByRole("link", { name });

describe("MobileTabBar", () => {
  afterEach(() => {
    counts.accountsNeedingAttention = 0;
  });

  it("shows Hôm nay, Hội thoại, Khách hàng and Thêm", () => {
    renderAt("/lumi/dashboard");

    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toEqual([
      "/lumi/dashboard",
      "/lumi/conversations",
      "/lumi/customers",
      "/lumi/more",
    ]);
    expect(tab("Today")).toHaveAttribute("aria-current", "page");
    expect(tab(/Conversations/)).toHaveTextContent("6");
  });

  it("keeps a tab lit on its section's sub-pages", () => {
    renderAt("/lumi/followups");

    expect(tab(/Conversations/)).toHaveAttribute("aria-current", "page");
  });

  it("lights Thêm on pages without a tab of their own", () => {
    renderAt("/lumi/orders");

    expect(tab(/More/)).toHaveAttribute("aria-current", "page");
    expect(tab("Today")).not.toHaveAttribute("aria-current");
  });

  it("drops the tabs a member may not open", () => {
    renderAt(
      "/lumi/dashboard",
      ((ability: { subject: string }) =>
        ability.subject !== "CUSTOMER") as () => boolean,
    );

    expect(screen.queryByRole("link", { name: "Customers" })).toBeNull();
  });

  it("marks Thêm with a red dot while a channel fails", () => {
    counts.accountsNeedingAttention = 1;
    renderAt("/lumi/dashboard");

    expect(tab(/More/)).toHaveAccessibleName(/Channels blocked/);
  });

  it("leaves the screen to an open conversation and its composer", () => {
    renderAt("/lumi/conversations/c1");

    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
