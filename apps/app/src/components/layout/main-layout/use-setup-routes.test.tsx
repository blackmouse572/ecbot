import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSetupRoutes } from "./use-setup-routes";

vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "lumi" } }),
}));
vi.mock("@/routes/enterprise.nav", () => ({
  enterpriseNavItems: ({ baseUrl }: { baseUrl: string }) => [
    { label: "Usage", to: `${baseUrl}/usage` },
  ],
}));

describe("useSetupRoutes", () => {
  // A folded section hides its children outside its own pages, so an
  // enterprise item nested in one would vanish from most of the app.
  it("shows enterprise items at the top level, not inside a folded section", () => {
    const routes = renderHook(useSetupRoutes).result.current;

    expect(routes.map((item) => item.to)).toContain("/lumi/usage");
    for (const item of routes.filter((item) => item.foldItems)) {
      expect(item.items?.map((child) => child.to)).not.toContain("/lumi/usage");
    }
  });
});
