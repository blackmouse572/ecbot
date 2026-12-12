import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  put: vi.fn(),
}));
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@medusajs/ui", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  toast: { error: toastError, success: vi.fn() },
}));

vi.mock("@repo/client", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  accountControllerUpdateRepliesPausedV1: (o: unknown) => server.put(o),
}));

vi.mock("./workspace", () => ({
  useWorkspace: () => ({ workspace: { id: "ws-1", slug: "w" } }),
}));

import { accountQueryKeys, useUpdateRepliesPaused } from "./accounts";

const setup = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(accountQueryKeys.detail("shop-slug"), {
    data: { id: "acc-1", repliesPaused: true },
  });
  client.setQueryData(accountQueryKeys.list({}), {
    data: [
      { id: "acc-1", repliesPaused: true },
      { id: "acc-2", repliesPaused: true },
    ],
  });
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client }, children);
  const { result } = renderHook(() => useUpdateRepliesPaused("acc-1"), {
    wrapper,
  });
  const detail = () =>
    (client.getQueryData(accountQueryKeys.detail("shop-slug")) as A).data
      .repliesPaused;
  const list = () =>
    (client.getQueryData(accountQueryKeys.list({})) as A).data.map(
      (a: A) => a.repliesPaused,
    );
  return { result, detail, list };
};

describe("useUpdateRepliesPaused", () => {
  beforeEach(() => {
    server.put.mockReset();
    toastError.mockReset();
  });

  it("flips the detail and list caches before the server answers", async () => {
    server.put.mockReturnValue(new Promise(() => {}));
    const { result, detail, list } = setup();

    act(() => result.current.mutate(false));

    await waitFor(() => expect(detail()).toBe(false));
    expect(list()).toEqual([false, true]);
  });

  it("rolls back and says so when the server refuses", async () => {
    server.put.mockRejectedValue(new Error("boom"));
    const { result, detail, list } = setup();

    act(() => result.current.mutate(false));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    await waitFor(() => expect(detail()).toBe(true));
    expect(list()).toEqual([true, true]);
  });
});
