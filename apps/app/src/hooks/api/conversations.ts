import { readApiError } from "@/libs/api-error";
import { queryKeysFactory } from "@/libs/query-factory";
import { toast } from "@medusajs/ui";
import {
  conversationWorkspaceControllerGetV1,
  conversationWorkspaceControllerListMessagesV1,
  conversationWorkspaceControllerListV1,
  conversationWorkspaceControllerMarkReadV1,
  conversationWorkspaceControllerReactToMessageV1,
  conversationWorkspaceControllerSendMessageV1,
  conversationWorkspaceControllerUploadAttachmentV1,
  conversationWorkspaceControllerUpdateBotV1,
  conversationWorkspaceControllerUpdateTimezoneV1,
  conversationWorkspaceControllerUpdateStatusV1,
  type ChatAttachmentResponseDto,
  type ConversationGetResponseDto,
  type ConversationSendMessageRequestDto,
  type ConversationUpdateStatusRequestDto,
  type MessageGetResponseDto,
  type MessageReplyToResponseDto,
} from "@repo/client";
import type { InfiniteData } from "@tanstack/react-query";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import type { FileUIPart } from "ai";
import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { toFile } from "@/components/ai-chat/file-part";
import {
  flattenMessagePages,
  mergeNewestPage,
  type MessagePage,
} from "./message-pages";
import { useWorkspace } from "./workspace";

export type ConversationStatus = "OPEN" | "RESOLVED";
export type MessageDirection = "INBOUND" | "OUTBOUND";
export type MessageAuthorType = "USER" | "BOT" | "OPERATOR" | "SYSTEM";
export type MessageStatus = "PENDING" | "SENT" | "FAILED";

export const CONVERSATION_QUERY_KEY = "conversation" as const;

export type ConversationListQuery = {
  search?: string;
  page?: number;
  perPage?: number;
  status?: ConversationStatus[];
  accountType?: string[];
  account?: string;
  chatbot?: string;
  customer?: string;
  botEnabled?: boolean;
  /** Customer tag ids, comma separated: any of them matches. */
  tag?: string;
  /** Customer journey stages, comma separated. */
  stage?: string;
  orderBy?: string;
  orderDirection?: "ASC" | "DESC";
  /** Cache key only, never sent: keeps each workspace's rows apart. */
  workspace?: string;
  /** Cache key only: keeps the paged inbox apart from the single-page list. */
  infinite?: boolean;
};

export const conversationQueryKeys = {
  ...queryKeysFactory<typeof CONVERSATION_QUERY_KEY, ConversationListQuery>(
    CONVERSATION_QUERY_KEY,
  ),
  messages: (id: string, query?: { perPage?: number }) =>
    [CONVERSATION_QUERY_KEY, "messages", id, { query }] as const,
  /** Without a workspace this is the prefix that matches every workspace. */
  pausedCount: (workspace?: string) =>
    [
      CONVERSATION_QUERY_KEY,
      "paused-count",
      ...(workspace ? [workspace] : []),
    ] as const,
  /** Handed-off conversations still waiting for a person. Sits under "list"
   *  so the list invalidations that follow a resolve also refresh it. */
  waitingForStaff: (workspace?: string) =>
    [CONVERSATION_QUERY_KEY, "list", "waiting-for-staff", workspace] as const,
};

const MESSAGES_PER_PAGE = 50;
const LIST_REFETCH_MS = 20_000;
const DETAIL_REFETCH_MS = 15_000;
const MESSAGES_REFETCH_MS = 5_000;
const PAUSED_COUNT_REFETCH_MS = 30_000;

const toCsv = (values?: string[]) =>
  values && values.length > 0 ? values.join(",") : undefined;

/** One page of the inbox with the filters the API supports but OpenAPI omits. */
const fetchConversationList = (
  slug: string,
  query: ConversationListQuery,
  page?: number,
) =>
  conversationWorkspaceControllerListV1({
    path: { workspace: slug },
    query: {
      search: query.search,
      page,
      perPage: query.perPage,
      orderBy: query.orderBy,
      orderDirection: query.orderDirection,
      ...(toCsv(query.status) && { status: toCsv(query.status) }),
      ...(toCsv(query.accountType) && {
        accountType: toCsv(query.accountType),
      }),
      ...(query.account && { account: query.account }),
      ...(query.chatbot && { chatbot: query.chatbot }),
      ...(query.customer && { customer: query.customer }),
      ...(query.tag && { tag: query.tag }),
      ...(query.stage && { stage: query.stage }),
      ...(query.botEnabled !== undefined && {
        botEnabled: String(query.botEnabled),
      }),
    } as A,
  }).then((res) => res.data as A);

export const useConversations = (query: ConversationListQuery = {}) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, isError, error, ...rest } = useQuery({
    queryKey: conversationQueryKeys.list({ workspace: slug, ...query }),
    enabled: !!slug,
    refetchInterval: (q) =>
      q.state.status === "error" ? false : LIST_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: () => fetchConversationList(slug!, query, query.page),
  });

  const body = data as A;
  return {
    ...rest,
    isError,
    error,
    conversations: (body?.data as ConversationGetResponseDto[]) ?? [],
    count: (body?._metadata?.pagination?.total as number | undefined) ?? 0,
  };
};

/** One page of the inbox, newest first. */
type ConversationPage = {
  conversations: ConversationGetResponseDto[];
  total: number;
};

const CONVERSATIONS_PER_PAGE = 50;
/** Within this many pixels of the top the inbox counts as "at the head". */
export const CONVERSATION_LIST_HEAD_SLACK_PX = 24;

/**
 * The inbox list, one page at a time: every conversation stays reachable, not
 * just the newest page (#CONV-C14). Same filters and key prefix as
 * `useConversations`, so a list invalidation refreshes both.
 */
export const useInfiniteConversations = (query: ConversationListQuery = {}) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();
  const queryKey = useMemo(
    () =>
      conversationQueryKeys.list({ workspace: slug, ...query, infinite: true }),
    [slug, query],
  );

  const result = useInfiniteQuery<ConversationPage, Error>({
    queryKey,
    enabled: !!slug,
    initialPageParam: 1,
    // React Query refetches every loaded page on an interval, so polling while
    // the operator has scrolled five pages deep would cost five list queries a
    // tick. The poll runs while the newest page is all that is loaded; deeper
    // lists refresh on window focus, on the mutations that invalidate
    // `lists()`, and on `collapseToNewestPage` once the list is back at the top.
    refetchInterval: (q) =>
      q.state.status === "error" || (q.state.data?.pages.length ?? 0) > 1
        ? false
        : LIST_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: async ({ pageParam }) => {
      const body = await fetchConversationList(
        slug!,
        { ...query, perPage: CONVERSATIONS_PER_PAGE },
        pageParam as number,
      );
      return {
        conversations: (body?.data ?? []) as ConversationGetResponseDto[],
        total: (body?._metadata?.pagination?.total as number) ?? 0,
      };
    },
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce(
        (count, page) => count + page.conversations.length,
        0,
      );
      return loaded < lastPage.total ? pages.length + 1 : undefined;
    },
  });

  /**
   * Drops the pages loaded below the newest one. Called when the list is
   * scrolled back to the top: those rows are out of view, and with them gone
   * the 20 s poll (which refetches every loaded page) runs again on the head
   * instead of staying off for the rest of the session.
   */
  const collapseToNewestPage = useCallback(() => {
    queryClient.setQueryData<InfiniteData<ConversationPage, number>>(
      queryKey,
      (old) =>
        old && old.pages.length > 1
          ? {
              pages: old.pages.slice(0, 1),
              pageParams: old.pageParams.slice(0, 1),
            }
          : old,
    );
  }, [queryClient, queryKey]);

  return {
    ...result,
    conversations:
      result.data?.pages.flatMap((page) => page.conversations) ?? [],
    count: result.data?.pages[0]?.total ?? 0,
    collapseToNewestPage,
  };
};

/** Id of the customer's most recent conversation, or null when they have none. */
export const latestCustomerConversationQueryOptions = (
  slug: string,
  customerId: string,
) => ({
  queryKey: [CONVERSATION_QUERY_KEY, "latest-for-customer", customerId],
  queryFn: () =>
    conversationWorkspaceControllerListV1({
      path: { workspace: slug },
      query: {
        perPage: 1,
        orderBy: "lastMessageAt",
        orderDirection: "DESC",
        customer: customerId,
      } as A,
    }).then(
      (res) =>
        ((res.data as A)?.data?.[0] as ConversationGetResponseDto | undefined)
          ?.id ?? null,
    ),
});

export const useConversation = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data, ...rest } = useQuery({
    queryKey: conversationQueryKeys.detail(id ?? ""),
    enabled: !!slug && !!id,
    refetchInterval: (query) =>
      query.state.status === "error" ? false : DETAIL_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: () =>
      conversationWorkspaceControllerGetV1({
        path: { workspace: slug!, id: id! },
      }).then((res) => res.data as A),
  });

  return {
    ...rest,
    conversation: (data as A)?.data as ConversationGetResponseDto | undefined,
  };
};

/** One page of a conversation's messages, as the infinite query holds it. */
const fetchMessagePage = async (
  slug: string,
  id: string,
  page: number,
): Promise<MessagePage> => {
  const res = await conversationWorkspaceControllerListMessagesV1({
    path: { workspace: slug, id },
    query: { page, perPage: MESSAGES_PER_PAGE },
  });
  const body = res.data as A;
  return {
    data: (body?.data as MessageGetResponseDto[]) ?? [],
    page,
    total: (body?._metadata?.pagination?.total as number | undefined) ?? 0,
  };
};

export const useConversationMessages = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();
  const messagesKey = conversationQueryKeys.messages(id ?? "", {
    perPage: MESSAGES_PER_PAGE,
  });

  // Not polled itself: a refetch would reload every page scrolled into.
  const query = useInfiniteQuery<MessagePage, Error>({
    queryKey: messagesKey,
    enabled: !!slug && !!id,
    refetchOnWindowFocus: false,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      fetchMessagePage(slug!, id!, pageParam as number),
    getNextPageParam: (lastPage) =>
      lastPage.data.length === MESSAGES_PER_PAGE
        ? lastPage.page + 1
        : undefined,
  });

  // The poll: fetch the newest page only and merge it into the cache above.
  useQuery({
    queryKey: [...messagesKey, "newest"],
    enabled: !!slug && !!id && query.isSuccess,
    // Just loaded with the page above, so the first poll waits a tick.
    initialData: 0,
    initialDataUpdatedAt: () => Date.now(),
    staleTime: MESSAGES_REFETCH_MS,
    refetchInterval: (q) =>
      q.state.status === "error" ? false : MESSAGES_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const fresh = await fetchMessagePage(slug!, id!, 1);
      queryClient.setQueryData<InfiniteData<MessagePage>>(messagesKey, (old) =>
        mergeNewestPage(old, fresh),
      );
      return fresh.total;
    },
  });

  // Pages come newest-first (page 1 = newest 50). Older pages are fetched via
  // `fetchNextPage` on scroll-to-top and render above newer ones: oldest at
  // the top, newest at the bottom (#245).
  const messages = useMemo(
    () => flattenMessagePages(query.data?.pages),
    [query.data],
  );

  return { ...query, messages };
};

/** Stores each photo or file of an inbox reply, in order; rejects on the
 *  first the customer's channel refuses. */
export const useUploadReplyAttachments = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  return async (files: FileUIPart[]): Promise<ChatAttachmentResponseDto[]> =>
    Promise.all(
      files.map(async (part) => {
        const res = await conversationWorkspaceControllerUploadAttachmentV1({
          path: { workspace: slug!, id: id! },
          body: { file: await toFile(part) },
          throwOnError: true,
        });
        const saved = (res.data as { data?: ChatAttachmentResponseDto })?.data;
        if (!saved) throw new Error("Upload returned no file");
        return saved;
      }),
    );
};

export const useSendOperatorReply = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();

  const messagesKey = conversationQueryKeys.messages(id ?? "", {
    perPage: MESSAGES_PER_PAGE,
  });

  return useMutation<
    MessageGetResponseDto,
    Error,
    {
      text: string;
      retryOfClientNonce?: string;
      /** Photos or a file already stored with the attachments endpoint. */
      attachments?: ChatAttachmentResponseDto[];
      /** Their data URL parts, shown in the message until the server's. */
      previews?: FileUIPart[];
      /** The message this reply quotes. */
      replyTo?: MessageGetResponseDto;
    },
    { clientNonce: string; prev?: InfiniteData<MessagePage> }
  >({
    mutationFn: async (variables) => {
      const res = await conversationWorkspaceControllerSendMessageV1({
        path: { workspace: slug!, id: id! },
        body: {
          text: variables.text,
          ...(variables.attachments?.length && {
            attachments: variables.attachments.map(({ key, name }) => ({
              key,
              name,
            })),
          }),
          ...(variables.replyTo && { replyToMessageId: variables.replyTo.id }),
        },
      });
      return (res.data as A)?.data as MessageGetResponseDto;
    },
    onMutate: async (variables) => {
      if (!id) return { clientNonce: "" };
      await queryClient.cancelQueries({ queryKey: messagesKey });

      const clientNonce = variables.retryOfClientNonce ?? cryptoRandomId();
      const now = new Date().toISOString();

      const optimistic: MessageGetResponseDto & { _clientNonce: string } = {
        id: `tmp-${clientNonce}`,
        direction: "OUTBOUND",
        authorType: "OPERATOR",
        authorId: "self",
        text: variables.text,
        ...(variables.previews?.length && {
          attachments: variables.previews.map((p) => ({
            type: p.mediaType.startsWith("image/") ? "image" : "file",
            url: p.url,
            name: p.filename,
          })),
        }),
        ...(variables.replyTo && {
          replyTo: {
            kind: "message" as const,
            messageId: variables.replyTo.id,
            text: variables.replyTo.text ?? undefined,
            fromCustomer: variables.replyTo.direction === "INBOUND",
          },
        }),
        status: "PENDING",
        dateSent: now,
        createdAt: now,
        _clientNonce: clientNonce,
      };

      const prev =
        queryClient.getQueryData<InfiniteData<MessagePage>>(messagesKey);

      queryClient.setQueryData<InfiniteData<MessagePage>>(
        messagesKey,
        (curr) => {
          if (!curr || curr.pages.length === 0) {
            return {
              pages: [
                {
                  data: [optimistic],
                  page: 1,
                  total: 1,
                },
              ],
              pageParams: [1],
            };
          }
          const [firstPage, ...restPages] = curr.pages;
          // Drop any existing tmp-* entry with the same nonce (retry path)
          const filtered = firstPage.data.filter(
            (m) =>
              !(
                "_clientNonce" in (m as unknown as Record<string, unknown>) &&
                (m as unknown as { _clientNonce?: string })._clientNonce ===
                  clientNonce
              ),
          );
          return {
            ...curr,
            pages: [
              {
                ...firstPage,
                data: [...filtered, optimistic],
                total: firstPage.total + 1,
              },
              ...restPages,
            ],
          };
        },
      );

      return { clientNonce, prev };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx?.clientNonce) return;
      queryClient.setQueryData<InfiniteData<MessagePage>>(
        messagesKey,
        (curr) => {
          if (!curr) return curr;
          return {
            ...curr,
            pages: curr.pages.map((page, idx) =>
              idx === 0
                ? {
                    ...page,
                    data: page.data.map((m) =>
                      (m as unknown as { _clientNonce?: string })
                        ._clientNonce === ctx.clientNonce
                        ? { ...m, status: "FAILED" as const }
                        : m,
                    ),
                  }
                : page,
            ),
          };
        },
      );
    },
    onSuccess: (serverMsg, _vars, ctx) => {
      if (!ctx?.clientNonce) return;
      queryClient.setQueryData<InfiniteData<MessagePage>>(
        messagesKey,
        (curr) => {
          if (!curr) return curr;
          return {
            ...curr,
            pages: curr.pages.map((page, idx) =>
              idx === 0
                ? {
                    ...page,
                    data: page.data.map((m) =>
                      (m as unknown as { _clientNonce?: string })
                        ._clientNonce === ctx.clientNonce
                        ? serverMsg
                        : m,
                    ),
                  }
                : page,
            ),
          };
        },
      );
      queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.lists(),
      });
      if (id) {
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.detail(id),
        });
      }
    },
  });
};

export type ReactToMessageAction = "react" | "unreact";

export const useReactToMessage = (
  id: string | undefined,
  currentOperatorId?: string,
) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  const messagesKey = conversationQueryKeys.messages(id ?? "", {
    perPage: MESSAGES_PER_PAGE,
  });

  return useMutation<
    MessageGetResponseDto,
    Error,
    { messageId: string; emoji: string; action: ReactToMessageAction },
    { prev?: InfiniteData<MessagePage> }
  >({
    mutationFn: async (variables) => {
      const res = await conversationWorkspaceControllerReactToMessageV1({
        path: { workspace: slug!, id: id!, messageId: variables.messageId },
        body: { emoji: variables.emoji, action: variables.action },
      });
      return (res.data as A)?.data as MessageGetResponseDto;
    },
    onMutate: async (variables) => {
      if (!id) return {};
      await queryClient.cancelQueries({ queryKey: messagesKey });

      const prev =
        queryClient.getQueryData<InfiniteData<MessagePage>>(messagesKey);
      const now = new Date().toISOString();

      queryClient.setQueryData<InfiniteData<MessagePage>>(
        messagesKey,
        (curr) => {
          if (!curr) return curr;
          return {
            ...curr,
            pages: curr.pages.map((page) => ({
              ...page,
              data: page.data.map((m) => {
                if (m.id !== variables.messageId) return m;
                const reactions = m.reactions ?? [];
                // Drop the operator's existing reaction with this emoji first
                // (covers both the unreact case and re-reacting cleanly).
                const withoutMine = reactions.filter(
                  (r) =>
                    !(
                      r.actorType === "operator" &&
                      r.actorId === currentOperatorId &&
                      r.emoji === variables.emoji
                    ),
                );
                return {
                  ...m,
                  reactions:
                    variables.action === "unreact"
                      ? withoutMine
                      : [
                          ...withoutMine,
                          {
                            emoji: variables.emoji,
                            actorType: "operator" as const,
                            actorId: currentOperatorId,
                            at: now,
                          },
                        ],
                };
              }),
            })),
          };
        },
      );

      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(messagesKey, ctx.prev);
      }
      // A 4xx says why in the operator's language; a 5xx is the channel's raw
      // developer error, so it gets the generic message.
      const { status, message } = readApiError(err);
      const reason = status && status < 500 ? message : undefined;
      toast.error(reason ?? t("conversations.reactions.toastFailed"));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: messagesKey });
    },
  });
};

export const useUpdateConversationStatus = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: { status: ConversationStatus; reason?: string }) =>
      conversationWorkspaceControllerUpdateStatusV1({
        path: { workspace: slug!, id: id! },
        body: body as A,
      }).then((res) => (res.data as A)?.data as ConversationGetResponseDto),
    onSuccess: () => {
      if (id) {
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.detail(id),
        });
        // Handing back to the bot leaves a note in the timeline.
        queryClient.invalidateQueries({
          queryKey: [CONVERSATION_QUERY_KEY, "messages", id],
        });
      }
      queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.lists(),
      });
      queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.pausedCount(),
      });
    },
  });
};

export const useUpdateConversationBot = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: { botEnabled: boolean; reason?: string }) =>
      conversationWorkspaceControllerUpdateBotV1({
        path: { workspace: slug!, id: id! },
        body,
      }).then((res) => res.data?.data as ConversationGetResponseDto),
    onSuccess: () => {
      if (id) {
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.detail(id),
        });
        // Handing back to the bot leaves a note in the timeline.
        queryClient.invalidateQueries({
          queryKey: [CONVERSATION_QUERY_KEY, "messages", id],
        });
      }
      queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.lists(),
      });
      queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.pausedCount(),
      });
    },
  });
};

export const useUpdateConversationTimezone = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (timezone: string | null) =>
      conversationWorkspaceControllerUpdateTimezoneV1({
        path: { workspace: slug!, id: id! },
        body: { timezone },
      }).then((res) => res.data?.data as ConversationGetResponseDto),
    onSuccess: () => {
      if (id) {
        queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.detail(id),
        });
      }
    },
  });
};

export const useMarkConversationRead = (id: string | undefined) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () =>
      conversationWorkspaceControllerMarkReadV1({
        path: { workspace: slug!, id: id! },
      }),
    onMutate: async () => {
      // Optimistically clear the unread badge in the list cache. The inbox is
      // an infinite query now, so a cache value is either `{ data }` (the
      // single-page list) or `{ pages: [{ conversations }] }`.
      await queryClient.cancelQueries({
        queryKey: conversationQueryKeys.lists(),
      });
      const prevData = queryClient.getQueriesData<A>({
        queryKey: conversationQueryKeys.lists(),
      });
      const read = (conv: A) =>
        conv.id === id ? { ...conv, unreadCount: 0 } : conv;
      queryClient.setQueriesData<A>(
        { queryKey: conversationQueryKeys.lists() },
        (curr: A) => {
          if (Array.isArray(curr?.data)) {
            return { ...curr, data: curr.data.map(read) };
          }
          if (Array.isArray(curr?.pages)) {
            return {
              ...curr,
              pages: curr.pages.map((page: A) => ({
                ...page,
                conversations: (page.conversations ?? []).map(read),
              })),
            };
          }
          return curr;
        },
      );
      return { prevData };
    },
    onError: (_err: unknown, _vars: unknown, ctx: A) => {
      // Rollback on error
      if (ctx?.prevData) {
        for (const [key, data] of ctx.prevData) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    // The cancel above drops a list that was still loading (a conversation
    // opened from a link), so fetch it again rather than wait for the poll.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.lists(),
      }),
  });
};

export const usePausedConversationsCount = () => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const { data } = useQuery({
    queryKey: conversationQueryKeys.pausedCount(slug),
    enabled: !!slug,
    refetchInterval: (query) =>
      query.state.status === "error" ? false : PAUSED_COUNT_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: () =>
      conversationWorkspaceControllerListV1({
        path: { workspace: slug! },
        query: {
          page: 1,
          perPage: 1,
          // Conversations a human is handling (bot off) need operator attention
          botEnabled: "false",
        } as A,
      }).then((res) => res.data as A),
  });

  return ((data as A)?._metadata?.pagination?.total as number | undefined) ?? 0;
};

const WAITING_FOR_STAFF_PAGE_SIZE = 20;

type WaitingPage = {
  conversations: ConversationGetResponseDto[];
  total: number;
};

/**
 * Conversations a handoff took out of the bot's hands and nobody has resolved
 * yet, across the workspace. The Followups page lists them next to scheduled
 * reminders so someone working from that page sees the customer.
 */
export const useWaitingForStaffConversations = () => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  const query = useInfiniteQuery<WaitingPage, Error>({
    queryKey: conversationQueryKeys.waitingForStaff(slug),
    enabled: !!slug,
    initialPageParam: 1,
    refetchInterval: (q) =>
      q.state.status === "error" ? false : LIST_REFETCH_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    queryFn: async ({ pageParam }) => {
      const res = await conversationWorkspaceControllerListV1({
        path: { workspace: slug! },
        query: {
          page: pageParam as number,
          perPage: WAITING_FOR_STAFF_PAGE_SIZE,
          // Custom filters supported by the backend but absent from the
          // OpenAPI types: `needsStaff` is an unresolved handoff.
          needsStaff: "true",
        } as A,
      });
      const body = res.data as A;
      return {
        conversations: (body?.data ?? []) as ConversationGetResponseDto[],
        total: (body?._metadata?.pagination?.total ?? 0) as number,
      };
    },
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce(
        (count, page) => count + page.conversations.length,
        0,
      );
      return loaded < lastPage.total ? pages.length + 1 : undefined;
    },
  });

  return {
    ...query,
    conversations:
      query.data?.pages.flatMap((page) => page.conversations) ?? [],
    count: query.data?.pages[0]?.total ?? 0,
  };
};

function cryptoRandomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export type {
  ConversationGetResponseDto,
  ConversationSendMessageRequestDto,
  ConversationUpdateStatusRequestDto,
  MessageGetResponseDto,
  MessageReplyToResponseDto,
};
