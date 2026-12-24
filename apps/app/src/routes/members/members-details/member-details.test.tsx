import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  isOwner: true,
  meId: "owner",
  activityQuery: undefined as unknown,
}));

const member = {
  id: "m2",
  workspace: "w1",
  joinedAt: "2026-09-03T10:00:00Z",
  updatedAt: "2026-11-20T10:00:00Z",
  user: {
    id: "u2",
    name: "Trần Quốc Bảo",
    email: "bao@lumi.vn",
    avatar: "https://cdn.example/bao.png",
    country: { name: "Việt Nam" },
  },
  role: { id: "r1", name: "Sales", type: "WORKSPACE_MEMBER", isActive: true },
};

vi.mock("@/hooks/api", () => ({
  useWorkspaceMember: () => ({ member, isLoading: false, isError: false }),
  useMe: () => ({
    user: {
      id: state.meId,
      workspaceMember: {
        role: { permissions: [{ subject: "CONVERSATION", action: ["read"] }] },
      },
    },
  }),
  useDeleteWorkspaceMember: () => ({ mutateAsync: vi.fn() }),
}));
// Radix only draws the photo once it loads, which jsdom never does.
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    Avatar: ({ src }: { src?: string }) =>
      src ? <img src={src} alt="" /> : <span />,
  };
});
vi.mock("@/hooks/api/workspace-roles", () => ({
  useWorkspaceRole: () => ({
    role: { permissions: [{ subject: "CONVERSATION", action: ["manage"] }] },
  }),
}));
vi.mock("@/hooks/api/workspace-activities", () => ({
  useWorkspaceActivities: (query: unknown) => {
    state.activityQuery = query;
    return { activities: [], isLoading: false, isError: false };
  },
}));
vi.mock("@/hooks/use-is-workspace-owner", () => ({
  useIsWorkspaceOwner: () => ({ isOwner: state.isOwner, isPending: false }),
}));
vi.mock("@repo/ui/layout", () => {
  const Page = ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  );
  Page.Main = Page;
  Page.Sidebar = Page;
  return { TwoColumnPage: Page };
});

import { MemberDetails } from "./member-details";

const renderPage = () =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={["/lumi/settings/members/m2"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/settings/members/:id"
            element={<MemberDetails />}
          />
        </Routes>
      </MemoryRouter>
    </TooltipProvider>,
  );

describe("MemberDetails", () => {
  beforeEach(() => {
    state.isOwner = true;
    state.meId = "owner";
    state.activityQuery = undefined;
  });

  it("gives the owner change role, the role breakdown and the activity", () => {
    renderPage();

    expect(screen.getByRole("button", { name: "Change role" })).toBeVisible();
    expect(screen.getByRole("link", { name: /View role/ })).toBeVisible();
    expect(screen.getByText("Full access")).toBeVisible();
    expect(state.activityQuery).toMatchObject({ by: "u2" });
  });

  it("shows another member only who they are and their role", () => {
    state.isOwner = false;
    state.meId = "u9";
    renderPage();

    expect(screen.getByText("Trần Quốc Bảo")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Change role" })).toBeNull();
    expect(screen.queryByRole("link", { name: /View role/ })).toBeNull();
    expect(screen.queryByText("Full access")).toBeNull();
    expect(state.activityQuery).toBeUndefined();
  });

  it("shows a member their own permissions and activity", () => {
    state.isOwner = false;
    state.meId = "u2";
    renderPage();

    expect(screen.queryByRole("button", { name: "Change role" })).toBeNull();
    expect(screen.getByText("View")).toBeVisible();
    expect(state.activityQuery).toMatchObject({ by: "u2" });
  });

  it("shows the member's photo and no last-updated row", () => {
    const { container } = renderPage();
    expect(
      container.querySelector('img[src="https://cdn.example/bao.png"]'),
    ).toBeInTheDocument();
    expect(screen.queryByText("Updated At")).not.toBeInTheDocument();
    expect(screen.getByText("Joined At")).toBeInTheDocument();
  });
});
