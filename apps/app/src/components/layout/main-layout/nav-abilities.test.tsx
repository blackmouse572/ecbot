import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { useCoreRoutes } from "./use-core-routes";
import { useMarketingRoutes } from "./use-marketing-routes";
import { useSetupRoutes } from "./use-setup-routes";

vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({
    flags: { customerSources: true, marketing: true },
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "lumi" } }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ enabled: true }),
}));

type NavItem = {
  to: string;
  ability?: { action: string; subject: string };
  items?: NavItem[];
};
const flatten = (items: NavItem[]): NavItem[] =>
  items.flatMap((item) => [item, ...flatten(item.items ?? [])]);
const abilityOf = (items: NavItem[], to: string) =>
  flatten(items).find((item) => item.to === to)?.ability;

type Ability = NonNullable<NavItem["ability"]>;
// What the sidebar shows: NavItem drops an item whose ability fails, and its
// children with it.
const reachable = (items: NavItem[], can: (a: Ability) => boolean): string[] =>
  items
    .filter((item) => !item.ability || can(item.ability))
    .flatMap((item) => [item.to, ...reachable(item.items ?? [], can)]);
const readOnly =
  (...subjects: string[]) =>
  (a: Ability) =>
    a.action === "read" && subjects.includes(a.subject);

// The built-in Marketing and Developer roles only view conversations and
// customers, and Sales has no marketing, so each entry asks for read on the
// area's own permission.
describe("nav abilities", () => {
  const core = () =>
    [
      ...renderHook(useCoreRoutes).result.current,
      ...renderHook(useSetupRoutes).result.current,
    ] as NavItem[];
  const marketing = () =>
    renderHook(useMarketingRoutes, { wrapper: MemoryRouter }).result
      .current as NavItem[];

  it.each([
    ["/lumi/conversations", "CONVERSATION"],
    ["/lumi/followups", "CONVERSATION"],
    ["/lumi/orders", "ORDER"],
    ["/lumi/product-groups", "ORDER"],
    ["/lumi/customers", "CUSTOMER"],
  ])("%s needs read %s", (to, subject) => {
    expect(abilityOf(core(), to)).toEqual({ action: "read", subject });
  });

  it.each([
    "/lumi/marketing",
    "/lumi/marketing/sends",
    "/lumi/marketing/arrivals",
  ])("%s needs read MARKETING", (to) => {
    expect(abilityOf(marketing(), to)).toEqual({
      action: "read",
      subject: "MARKETING",
    });
  });

  it("Sales reaches conversations, follow-ups, orders and customers", () => {
    const sales = readOnly("CONVERSATION", "CUSTOMER", "ORDER", "CHATBOT");
    expect(reachable(core(), sales)).toEqual(
      expect.arrayContaining([
        "/lumi/conversations",
        "/lumi/followups",
        "/lumi/orders",
        "/lumi/product-groups",
        "/lumi/customers",
      ]),
    );
  });

  it("Marketing reaches follow-ups without the Agents group", () => {
    const marketingRole = readOnly("CONVERSATION", "CUSTOMER", "ORDER");
    const shown = reachable(core(), marketingRole);
    expect(shown).toContain("/lumi/followups");
    expect(shown).not.toContain("/lumi/chatbot");
  });
});
