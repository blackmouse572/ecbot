import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const {
  reactToMessage,
  toastError,
  listMessages,
  listConversations,
  markRead,
} = vi.hoisted(() => ({
  reactToMessage: vi.fn(),
  toastError: vi.fn(),
  listMessages: vi.fn(),
  listConversations: vi.fn(),
  markRead: vi.fn(),
}));

vi.mock("@repo/client", () => ({
  conversationWorkspaceControllerReactToMessageV1: reactToMessage,
  conversationWorkspaceControllerListMessagesV1: listMessages,
  conversationWorkspaceControllerListV1: listConversations,
  conversationWorkspaceControllerMarkReadV1: markRead,
}));

vi.mock("./workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "w" } }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    toast: { ...actual.toast, error: toastError },
  };
});

import {
  conversationQueryKeys,
  useConversationMessages,
  useConversations,
  useInfiniteConversations,
  useMarkConversationRead,
  useReactToMessage,
} from "./conversations";

const messagesKey = conversationQueryKeys.messages("conv-1", { perPage: 50 });

const seedMessages = (client: QueryClient) => {
  client.setQueryData(messagesKey, {
    pages: [
      {
        data: [
          {
            id: "msg-1",
            direction: "INBOUND",
            authorType: "USER",
            authorId: "user-1",
            text: "hi",
            dateSent: "2026-01-01T00:00:00Z",
            createdAt: "2026-01-01T00:00:00Z",
            reactions: [],
          },
        ],
        page: 1,
        total: 1,
      },
    ],
    pageParams: [1],
  });
};

describe("useConversationMessages", () => {
  // Endpoint serves newest-first pages (page 1 = newest 50, chronological
  // within the page); page 2 (fetched by scrolling up) is the 50 older ones.
  const makePage = (prefix: string) => ({
    data: {
      data: Array.from({ length: 50 }, (_, i) => ({ id: `${prefix}${i}` })),
      _metadata: { pagination: { total: 200 } },
    },
  });

  it("stacks older pages above newer ones so the newest message is at the bottom", async () => {
    listMessages.mockImplementation(async ({ query }: A) =>
      query.page === 1 ? makePage("new") : makePage("old"),
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useConversationMessages("conv-1"), {
      wrapper,
    });

    // Initial load: only the newest page, in chronological order.
    await waitFor(() => expect(result.current.messages).toHaveLength(50));
    expect(result.current.messages[0].id).toBe("new0");
    expect(result.current.messages.at(-1)!.id).toBe("new49");

    // Scroll-to-top loads the older page; it must sit ABOVE the newer one.
    result.current.fetchNextPage();
    await waitFor(() => expect(result.current.messages).toHaveLength(100));
    expect(result.current.messages[0].id).toBe("old0");
    expect(result.current.messages[49].id).toBe("old49");
    expect(result.current.messages[50].id).toBe("new0");
    expect(result.current.messages.at(-1)!.id).toBe("new49");
  });
});

describe("useInfiniteConversations", () => {
  // The client mock is shared and never cleared between tests here, so this
  // test leaves no calls behind for the ones that count them.
  afterEach(() => listConversations.mockReset());

  it("loads the next page so every conversation is reachable", async () => {
    listConversations.mockImplementation(async ({ query }: A) => ({
      data: {
        data: [
          {
            id: query.page === 1 ? "newest" : "older",
          },
        ],
        _metadata: { pagination: { total: 2 } },
      },
    }));

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useInfiniteConversations({}), {
      wrapper,
    });

    await waitFor(() =>
      expect(result.current.conversations).toEqual([{ id: "newest" }]),
    );
    expect(result.current.hasNextPage).toBe(true);

    result.current.fetchNextPage();

    await waitFor(() =>
      expect(result.current.conversations).toEqual([
        { id: "newest" },
        { id: "older" },
      ]),
    );
    expect(listConversations).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ page: 2, perPage: 50 }),
      }),
    );
  });

  // Back at the head the older pages are out of view; dropping them lets the
  // 20 s poll run again (it refetches every loaded page, so it stays off while
  // more than one is cached).
  it("drops the older pages when the list returns to the head", async () => {
    listConversations.mockImplementation(async ({ query }: A) => ({
      data: {
        data: [{ id: query.page === 1 ? "newest" : "older" }],
        _metadata: { pagination: { total: 2 } },
      },
    }));

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useInfiniteConversations({}), {
      wrapper,
    });

    await waitFor(() => expect(result.current.conversations).toHaveLength(1));
    result.current.fetchNextPage();
    await waitFor(() => expect(result.current.conversations).toHaveLength(2));

    act(() => result.current.collapseToNewestPage());

    await waitFor(() =>
      expect(result.current.conversations).toEqual([{ id: "newest" }]),
    );
    // The head is not empty, so the operator can scroll down again.
    expect(result.current.hasNextPage).toBe(true);
  });
});

describe("useReactToMessage", () => {
  it("optimistically adds an operator reaction to the matching message", async () => {
    reactToMessage.mockResolvedValue({
      data: {
        data: {
          id: "msg-1",
          direction: "INBOUND",
          authorType: "USER",
          authorId: "user-1",
          text: "hi",
          dateSent: "2026-01-01T00:00:00Z",
          createdAt: "2026-01-01T00:00:00Z",
          reactions: [
            {
              emoji: "👍",
              actorType: "operator",
              actorId: "op-1",
              at: "2026-01-01T00:00:01Z",
            },
          ],
        },
      },
    });

    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    seedMessages(client);
    const localWrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useReactToMessage("conv-1", "op-1"), {
      wrapper: localWrapper,
    });

    result.current.mutate({ messageId: "msg-1", emoji: "👍", action: "react" });

    // Optimistic update happens synchronously inside onMutate.
    await waitFor(() => {
      const cached = client.getQueryData<A>(messagesKey);
      expect(cached.pages[0].data[0].reactions).toHaveLength(1);
    });
    const cached = client.getQueryData<A>(messagesKey);
    expect(cached.pages[0].data[0].reactions[0]).toMatchObject({
      emoji: "👍",
      actorType: "operator",
      actorId: "op-1",
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(reactToMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        path: { workspace: "w", id: "conv-1", messageId: "msg-1" },
        body: { emoji: "👍", action: "react" },
      }),
    );
  });

  it("optimistically replaces the page's earlier reaction, whoever added it", async () => {
    reactToMessage.mockReturnValue(new Promise(() => {}));
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    seedMessages(client);
    client.setQueryData<A>(messagesKey, (curr: A) => ({
      ...curr,
      pages: curr.pages.map((page: A) => ({
        ...page,
        data: page.data.map((m: A) =>
          m.id === "msg-1"
            ? {
                ...m,
                reactions: [
                  {
                    emoji: "❤️",
                    actorType: "operator",
                    actorId: "op-2",
                    at: "2026-01-01T00:00:01Z",
                  },
                  {
                    emoji: "😂",
                    actorType: "customer",
                    actorId: "cust-1",
                    at: "2026-01-01T00:00:01Z",
                  },
                ],
              }
            : m,
        ),
      })),
    }));
    const localWrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useReactToMessage("conv-1", "op-1"), {
      wrapper: localWrapper,
    });

    result.current.mutate({ messageId: "msg-1", emoji: "👍", action: "react" });

    await waitFor(() => {
      const cached = client.getQueryData<A>(messagesKey);
      expect(cached.pages[0].data[0].reactions.map((r: A) => r.emoji)).toEqual([
        "😂",
        "👍",
      ]);
    });
  });

  it("rolls back the optimistic reaction and toasts on error", async () => {
    reactToMessage.mockRejectedValue(new Error("boom"));

    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    seedMessages(client);
    const localWrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useReactToMessage("conv-1", "op-1"), {
      wrapper: localWrapper,
    });

    result.current.mutate({ messageId: "msg-1", emoji: "🔥", action: "react" });

    await waitFor(() => expect(result.current.isError).toBe(true));

    const cached = client.getQueryData<A>(messagesKey);
    expect(cached.pages[0].data[0].reactions).toHaveLength(0);
    expect(toastError).toHaveBeenCalledWith(
      "conversations.reactions.toastFailed",
    );
  });

  // A 4xx carries a translated reason the operator can act on; a 5xx carries
  // the channel's raw developer error, so it keeps the generic toast.
  it.each([
    [
      422,
      "Reactions are not supported on this channel.",
      "Reactions are not supported on this channel.",
    ],
    [
      502,
      "Instagram react failed (HTTP 400): bad",
      "conversations.reactions.toastFailed",
    ],
  ])("on a %i, toasts %s as %s", async (status, message, shown) => {
    toastError.mockClear();
    reactToMessage.mockRejectedValue({
      response: { status, data: { message } },
    });

    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    seedMessages(client);
    const localWrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useReactToMessage("conv-1", "op-1"), {
      wrapper: localWrapper,
    });

    result.current.mutate({ messageId: "msg-1", emoji: "🔥", action: "react" });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(toastError).toHaveBeenCalledWith(shown);
  });
});

describe("useMarkConversationRead", () => {
  // Opening a conversation from a link marks it read while the list is still
  // loading. The optimistic update cancels that first load, so the list must
  // be fetched again or it stays empty until the next poll.
  it("refetches a conversation list it cancelled before it loaded", async () => {
    let resolveFirst: (v: unknown) => void = () => {};
    listConversations
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveFirst = resolve)),
      )
      .mockResolvedValue({ data: { data: [{ id: "conv-1" }] } });
    markRead.mockResolvedValue({});

    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const localWrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(
      () => ({
        list: useConversations({ perPage: 50 }),
        markRead: useMarkConversationRead("conv-1"),
      }),
      { wrapper: localWrapper },
    );

    await waitFor(() => expect(listConversations).toHaveBeenCalledTimes(1));
    result.current.markRead.mutate();
    resolveFirst({ data: { data: [] } });

    await waitFor(() =>
      expect(result.current.list.conversations).toEqual([{ id: "conv-1" }]),
    );
  });

  // The inbox is an infinite query, so its cache is `{ pages }` rather than
  // `{ data }`: the badge has to clear there too, not only after the refetch.
  it("clears the unread badge in the paged inbox cache", async () => {
    markRead.mockResolvedValue({});

    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const listKey = conversationQueryKeys.list({
      workspace: "w",
      infinite: true,
    });
    client.setQueryData(listKey, {
      pages: [
        {
          conversations: [
            { id: "conv-1", unreadCount: 3 },
            { id: "conv-2", unreadCount: 1 },
          ],
          total: 2,
        },
      ],
      pageParams: [1],
    });
    const localWrapper = ({ children }: PropsWithChildren) =>
      createElement(QueryClientProvider, { client }, children);

    const { result } = renderHook(() => useMarkConversationRead("conv-1"), {
      wrapper: localWrapper,
    });
    result.current.mutate();

    await waitFor(() => {
      const cached = client.getQueryData<A>(listKey);
      expect(cached.pages[0].conversations[0].unreadCount).toBe(0);
    });
    const cached = client.getQueryData<A>(listKey);
    expect(cached.pages[0].conversations[1].unreadCount).toBe(1);
  });
});
