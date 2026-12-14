import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";

const { applyTag, removeTag } = vi.hoisted(() => ({
  applyTag: vi.fn(),
  removeTag: vi.fn(),
}));

vi.mock("@repo/client", () => ({
  customerTagAssignmentWorkspaceControllerApplyV1: applyTag,
  customerTagAssignmentWorkspaceControllerRemoveV1: removeTag,
  customerTagAssignmentWorkspaceControllerListV1: vi.fn(),
  customerTagWorkspaceControllerListV1: vi.fn(),
}));

vi.mock("./workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "w" } }),
}));

import {
  customerTagAssignmentQueryKeys,
  useApplyCustomerTag,
  useRemoveCustomerTag,
} from "./customer-tag-assignments";
import { customerTagQueryKeys } from "./customer-tags";

const vip = { id: "tag-vip", name: "Khách VIP" };
const hot = { id: "tag-hot", name: "Quan tâm" };
const key = customerTagAssignmentQueryKeys.byCustomer("c1");

const setup = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(customerTagQueryKeys.list(), [vip, hot]);
  client.setQueryData(key, [
    { id: "a1", tag: vip, createdAt: "2026-12-01T00:00:00Z" },
  ]);
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client }, children);
  return { client, wrapper };
};

const tagIds = (client: QueryClient) =>
  client.getQueryData<{ tag: { id: string } }[]>(key)?.map((row) => row.tag.id);

describe("useApplyCustomerTag", () => {
  it("shows the tag before the server answers", async () => {
    applyTag.mockReturnValue(new Promise(() => {}));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useApplyCustomerTag("c1"), {
      wrapper,
    });

    act(() => result.current.mutate("tag-hot"));

    await waitFor(() => expect(tagIds(client)).toEqual(["tag-vip", "tag-hot"]));
  });

  it("takes the tag off again when the save fails", async () => {
    applyTag.mockRejectedValue(new Error("boom"));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useApplyCustomerTag("c1"), {
      wrapper,
    });

    act(() => result.current.mutate("tag-hot"));

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(tagIds(client)).toEqual(["tag-vip"]);
  });
});

describe("useRemoveCustomerTag", () => {
  it("removes at once and puts the tag back when the save fails", async () => {
    let fail: (error: Error) => void = () => {};
    removeTag.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useRemoveCustomerTag("c1"), {
      wrapper,
    });

    act(() => result.current.mutate("tag-vip"));
    await waitFor(() => expect(tagIds(client)).toEqual([]));

    act(() => fail(new Error("boom")));
    await waitFor(() => expect(tagIds(client)).toEqual(["tag-vip"]));
  });
});
