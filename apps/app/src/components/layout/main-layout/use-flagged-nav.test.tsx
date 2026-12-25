import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCoreRoutes } from "./use-core-routes";
import { useMarketingRoutes } from "./use-marketing-routes";

const flags = vi.hoisted(() => ({
  customerSources: true,
  marketing: true,
}));
const orderSettings = vi.hoisted(() => ({ enabled: true }));
vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({ flags, isLoading: false, isError: false }),
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "lumi" } }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => orderSettings,
}));

const paths = (items: { to: string }[]) => items.map((item) => item.to);

describe("flagged nav items", () => {
  afterEach(() => {
    flags.customerSources = true;
    flags.marketing = true;
    orderSettings.enabled = true;
  });

  it("lists Đơn hàng, and Tiếp thị with Bài đăng, Chiến dịch, Khách đến từ and Nguồn khách, while their flags are on", () => {
    expect(paths(renderHook(useCoreRoutes).result.current)).toContain(
      "/lumi/orders",
    );
    const marketing = renderHook(useMarketingRoutes, {
      wrapper: MemoryRouter,
    }).result.current;
    expect(paths(marketing)).toEqual(["/lumi/marketing"]);
    expect(paths(marketing[0].items ?? [])).toEqual([
      "/lumi/marketing/posts",
      "/lumi/marketing/sends",
      "/lumi/marketing/arrivals",
      "/lumi/sources",
    ]);
  });

  it("keeps Nguồn khách on its own while marketing is off", () => {
    flags.marketing = false;

    expect(
      paths(
        renderHook(useMarketingRoutes, { wrapper: MemoryRouter }).result
          .current,
      ),
    ).toEqual(["/lumi/sources"]);
  });

  it("drops each one while its flag is off, and keeps Đơn hàng", () => {
    flags.customerSources = false;
    flags.marketing = false;

    expect(paths(renderHook(useCoreRoutes).result.current)).toContain(
      "/lumi/orders",
    );
    expect(
      renderHook(useMarketingRoutes, { wrapper: MemoryRouter }).result.current,
    ).toEqual([]);
  });

  it("shows Nhóm hàng alone while the shop keeps orders outside Ecbot", () => {
    orderSettings.enabled = false;

    const shown = paths(renderHook(useCoreRoutes).result.current);
    expect(shown).toContain("/lumi/product-groups");
    expect(shown).not.toContain("/lumi/orders");
  });
});
