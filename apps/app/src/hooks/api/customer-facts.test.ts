import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { describe, expect, it, vi } from "vitest";
import { rowKey } from "@/libs/optimistic";

const { createFact, updateFact, removeFact } = vi.hoisted(() => ({
  createFact: vi.fn(),
  updateFact: vi.fn(),
  removeFact: vi.fn(),
}));

vi.mock("@repo/client", () => ({
  customerFactWorkspaceControllerCreateV1: createFact,
  customerFactWorkspaceControllerUpdateV1: updateFact,
  customerFactWorkspaceControllerRemoveV1: removeFact,
  customerFactWorkspaceControllerListV1: vi.fn(),
}));

vi.mock("./workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "w" } }),
}));

import {
  customerFactQueryKeys,
  useCreateCustomerFact,
  useDeleteCustomerFact,
  useUpdateCustomerFact,
  type CustomerFactGetResponseDto,
} from "./customer-facts";

const key = customerFactQueryKeys.byCustomer("c1");
const allergy: CustomerFactGetResponseDto = {
  id: "f1",
  kind: "ALLERGY_DIET",
  text: "Dị ứng tôm",
  source: "CLASSIFIER",
  createdAt: "2026-12-01T00:00:00Z",
};

const setup = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  client.setQueryData(key, [allergy]);
  const wrapper = ({ children }: PropsWithChildren) =>
    createElement(QueryClientProvider, { client }, children);
  return { client, wrapper };
};

const facts = (client: QueryClient) =>
  client.getQueryData<CustomerFactGetResponseDto[]>(key) ?? [];

describe("customer fact mutations", () => {
  it("adds the fact at once and keeps its row key when the server id lands", async () => {
    let answer: (value: unknown) => void = () => {};
    createFact.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useCreateCustomerFact("c1"), {
      wrapper,
    });

    act(() => result.current.mutate({ kind: "PREFERENCE", text: "Size M" }));
    await waitFor(() => expect(facts(client)).toHaveLength(2));
    const temporaryId = facts(client)[1].id;
    expect(temporaryId).toMatch(/^tmp-/);

    act(() =>
      answer({
        data: {
          data: {
            id: "f2",
            kind: "PREFERENCE",
            text: "Size M",
            source: "STAFF",
            createdAt: "2026-12-14T00:00:00Z",
          },
        },
      }),
    );
    await waitFor(() => expect(facts(client)[1].id).toBe("f2"));
    expect(rowKey("f2")).toBe(temporaryId);
  });

  it("puts the old text back when an edit fails", async () => {
    let fail: (error: Error) => void = () => {};
    updateFact.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useUpdateCustomerFact("c1"), {
      wrapper,
    });

    act(() => result.current.mutate({ factId: "f1", text: "Dị ứng cua" }));
    await waitFor(() => expect(facts(client)[0].text).toBe("Dị ứng cua"));

    act(() => fail(new Error("boom")));
    await waitFor(() => expect(facts(client)[0].text).toBe("Dị ứng tôm"));
  });

  it("brings a deleted fact back when the delete fails", async () => {
    let fail: (error: Error) => void = () => {};
    removeFact.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const { client, wrapper } = setup();
    const { result } = renderHook(() => useDeleteCustomerFact("c1"), {
      wrapper,
    });

    act(() => result.current.mutate("f1"));
    await waitFor(() => expect(facts(client)).toHaveLength(0));

    act(() => fail(new Error("boom")));
    await waitFor(() => expect(facts(client)).toEqual([allergy]));
  });
});
