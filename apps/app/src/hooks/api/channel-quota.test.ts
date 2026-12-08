import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";

const quota = vi.hoisted(() => ({
  value: { used: 0, limit: null as number | null },
}));

vi.mock("@repo/client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  accountControllerGetChannelQuotaV1: vi.fn(async () => {
    if (quota.fail) throw new Error("network");
    return { data: { data: quota.value } };
  }),
}));

vi.mock("./workspace", () => ({
  useWorkspace: () => ({ workspace: { id: "ws-1", slug: "w" } }),
}));

import { useChannelQuota } from "./accounts";

const wrapper = ({ children }: PropsWithChildren) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return createElement(QueryClientProvider, { client }, children);
};

const quotaFor = async (used: number, limit: number | null) => {
  quota.value = { used, limit };
  const { result } = renderHook(() => useChannelQuota(), { wrapper });
  await waitFor(() => expect(result.current.limit).toBe(limit));
  return result.current;
};

describe("useChannelQuota", () => {
  it("is full once the used channels reach the plan limit", async () => {
    expect((await quotaFor(2, 2)).full).toBe(true);
    expect((await quotaFor(3, 2)).full).toBe(true);
  });

  it("has room below the limit", async () => {
    expect((await quotaFor(1, 2)).full).toBe(false);
  });

  it("leaves connect open while the quota can't be read", async () => {
    quota.fail = true;
    const { result } = renderHook(() => useChannelQuota(), { wrapper });
    await waitFor(() =>
      expect(result.current).toEqual({ full: false, limit: null }),
    );
    quota.fail = false;
  });

  it("is never full without a limit", async () => {
    expect(await quotaFor(9, null)).toEqual({ full: false, limit: null });
  });
});
