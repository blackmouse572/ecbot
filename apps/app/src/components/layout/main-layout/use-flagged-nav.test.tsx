import { renderHook } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useCoreRoutes } from "./use-core-routes";
import { useMarketingRoutes } from "./use-marketing-routes";

const flags = vi.hoisted(() => ({
  orders: true,
  customerSources: true,
  marketing: true,
}));
vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({ flags, isLoading: false, isError: false }),
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "lumi" } }),
}));

const paths = (items: { to: string }[]) => items.map((item) => item.to);

describe("flagged nav items", () => {
  afterEach(() => {
    flags.orders = true;
    flags.customerSources = true;
    flags.marketing = true;
  });

  it("lists Tổng quan, Bài đăng, Đã gửi and Nguồn khách while their flags are on", () => {
    expect(
      paths(
        renderHook(useMarketingRoutes, { wrapper: MemoryRouter }).result
          .current,
      ),
    ).toEqual([
      "/lumi/marketing",
      "/lumi/marketing/posts",
      "/lumi/marketing/sends",
      "/lumi/sources",
    ]);
  });

  it("drops each one while its flag is off", () => {
    flags.customerSources = false;
    flags.marketing = false;

    expect(
      renderHook(useMarketingRoutes, { wrapper: MemoryRouter }).result.current,
    ).toEqual([]);
  });

  // Every shop records orders now, so Đơn hàng no longer waits on a flag.
  it("lists Đơn hàng for every shop", () => {
    flags.orders = false;

    expect(paths(renderHook(useCoreRoutes).result.current)).toContain(
      "/lumi/orders",
    );
  });
});
