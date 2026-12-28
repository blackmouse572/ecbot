import type { BatchResult } from "@/hooks/use-batch-result-toast";
import { queryKeysFactory } from "@/libs/query-factory";
import type { RequestPaginationDto } from "@/libs/query-types";
import {
  knowledgeBaseWorkspaceControllerListV1,
  knowledgeBaseWorkspaceControllerGetV1,
  knowledgeItemWorkspaceControllerListV1,
  knowledgeItemWorkspaceControllerGetV1,
  chatbotKnowledgeItemWorkspaceControllerListV1,
  chatbotKnowledgeItemWorkspaceControllerLinkV1,
  chatbotKnowledgeItemWorkspaceControllerUnlinkV1,
  type KnowledgeBaseResponseDto,
  type KnowledgeItemResponseDto,
  type KnowledgeItemFilterRequestDto,
  type ChatbotKnowledgeItemBatchLinkRequestDto,
  type KnowledgeBaseWorkspaceControllerGetV1Response,
  type KnowledgeBaseWorkspaceControllerListV1Response,
  type KnowledgeItemWorkspaceControllerUpdateV1Response,
  type KnowledgeItemWorkspaceControllerListV1Response,
  type ChatbotKnowledgeItemResponseDto,
  knowledgeItemWorkspaceControllerBatchDeleteV1,
  knowledgeItemWorkspaceControllerBatchProcessV1,
  knowledgeItemWorkspaceControllerBatchTagV1,
  chatbotKnowledgeItemWorkspaceControllerBatchLinkV1,
  knowledgeItemWorkspaceControllerDeleteV1,
  knowledgeItemWorkspaceControllerCreateV1,
  type KnowledgeItemCreateRequestDto,
  knowledgeItemWorkspaceControllerUpdateV1,
  type KnowledgeItemUpdateRequestDto,
  knowledgeItemWorkspaceControllerLinkCheckV1,
  knowledgeItemWorkspaceControllerUpdateLinkV1,
  type KnowledgeItemLinkCheckResponseDto,
} from "@repo/client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type MutationOptions,
} from "@tanstack/react-query";
import { useWorkspace } from "./workspace";
import { knowledgeTagQueryKeys } from "./knowledge-tag";

export const KNOWLEDGE_BASE_QUERY_KEY = "knowledge-base" as const;
export const knowledgeBaseQueryKeys = {
  ...queryKeysFactory(KNOWLEDGE_BASE_QUERY_KEY),
  items: () => ["knowledge-base-items"] as const,
  itemList: (filters?: Record<string, A>) =>
    ["knowledge-base-items", "list", filters] as const,
  itemDetail: (id: string) => ["knowledge-base-items", "detail", id] as const,
  // Outside items(): refreshing item lists must not check pasted links again.
  linkCheck: (workspace: string, knowledgeBaseId: string, url: string) =>
    ["knowledge-base-link-check", workspace, knowledgeBaseId, url] as const,
};

// Knowledge Base Queries
export const knowledgeBaseListQueryOptions = (workspace: string) =>
  queryOptions({
    queryKey: knowledgeBaseQueryKeys.lists(),
    queryFn: () =>
      knowledgeBaseWorkspaceControllerListV1({
        path: { workspace },
      }).then(
        (res) =>
          res.data as A as KnowledgeBaseWorkspaceControllerListV1Response,
      ),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

export const knowledgeBaseDetailQueryOptions = (
  workspace: string,
  knowledgeBaseId: string,
) =>
  queryOptions({
    queryKey: knowledgeBaseQueryKeys.detail(knowledgeBaseId),
    queryFn: () =>
      knowledgeBaseWorkspaceControllerGetV1({
        path: { workspace, id: knowledgeBaseId, knowledgeBaseId },
      }).then(
        (res) => res.data as A as KnowledgeBaseWorkspaceControllerGetV1Response,
      ),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

export const useKnowledgeBases = (options?: { enabled?: boolean }) => {
  const { workspace } = useWorkspace();

  const { data, isError, error, ...rest } = useQuery({
    ...knowledgeBaseListQueryOptions(workspace!.slug),
    ...options,
  });

  return {
    ...rest,
    isError,
    error,
    knowledgeBases: data?.data as KnowledgeBaseResponseDto[] | undefined,
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

export const useKnowledgeBase = (
  knowledgeBaseId: string,
  options?: { enabled?: boolean },
) => {
  const { workspace } = useWorkspace();

  const { data, isError, error, ...rest } = useQuery({
    ...knowledgeBaseDetailQueryOptions(workspace!.slug, knowledgeBaseId),
    ...options,
  });

  return {
    ...rest,
    isError,
    error,
    knowledgeBase: data?.data as KnowledgeBaseResponseDto,
  };
};

// Knowledge Base Items Queries
export const knowledgeItemListQueryOptions = (
  workspace: string,
  knowledgeBaseId: string,
  filters?: Record<string, A>,
) =>
  queryOptions({
    queryKey: knowledgeBaseQueryKeys.itemList(filters),
    queryFn: () =>
      knowledgeItemWorkspaceControllerListV1({
        path: { workspace, knowledgeBaseId },
        query: filters,
      }).then(
        (res) =>
          res.data as A as KnowledgeItemWorkspaceControllerListV1Response,
      ),
    staleTime: 2 * 60 * 1000, // 2 minutes for list data
  });

export const KNOWLEDGE_ITEM_PENDING_STATUSES = ["READY", "PROCESSING"];

/** `refetchInterval` that watches a queued or running item, for up to 10 minutes. */
export const pollWhileKnowledgeItemPending = (query: {
  state: { data?: A; dataUpdateCount: number };
}) =>
  KNOWLEDGE_ITEM_PENDING_STATUSES.includes(query.state.data?.data?.status) &&
  query.state.dataUpdateCount < 200
    ? 3_000
    : false;

export const knowledgeItemDetailQueryOptions = (
  workspace: string,
  knowledgeBaseId: string,
  itemId: string,
) =>
  queryOptions({
    queryKey: knowledgeBaseQueryKeys.itemDetail(itemId),
    queryFn: () =>
      knowledgeItemWorkspaceControllerGetV1({
        path: { workspace, knowledgeBaseId, id: itemId },
      }).then(
        (res) =>
          res.data as A as KnowledgeItemWorkspaceControllerUpdateV1Response,
      ),
    staleTime: 5 * 60 * 1000, // 5 minutes for detail data
  });

export const useKnowledgeItems = (
  knowledgeBaseId: string,
  query?: Partial<RequestPaginationDto>,
  options?: { enabled?: boolean },
) => {
  const { workspace } = useWorkspace();
  const { data, isError, error, ...rest } = useQuery({
    ...knowledgeItemListQueryOptions(workspace!.slug, knowledgeBaseId, query),
    ...options,
  });

  return {
    ...rest,
    isError,
    error,
    items: data?.data as KnowledgeItemResponseDto[] | undefined,
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

export const useKnowledgeItem = (
  knowledgeBaseId: string,
  itemId: string,
  options?: {
    enabled?: boolean;
    refetchInterval?: typeof pollWhileKnowledgeItemPending;
  },
) => {
  const { workspace } = useWorkspace();

  const { data, isError, error, ...rest } = useQuery({
    ...knowledgeItemDetailQueryOptions(
      workspace!.slug,
      knowledgeBaseId,
      itemId,
    ),
    ...options,
  });

  return {
    ...rest,
    isError,
    error,
    item: data?.data as KnowledgeItemResponseDto,
  };
};

export const useBatchDeleteKnowledgeItems = (knowledgebaseId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation<BatchResult, Error, string[]>({
    mutationKey: ["batch-delete-knowledge-items"] as const,
    mutationFn: (ids: string[]) =>
      knowledgeItemWorkspaceControllerBatchDeleteV1({
        path: {
          knowledgeBaseId: knowledgebaseId,
          workspace: workspace!.slug,
        },
        body: { ids },
      }).then((res) => (res.data as A)?.data as BatchResult),
    onSuccess: (_, ids) => {
      for (const id of ids) {
        queryClient.removeQueries({
          queryKey: knowledgeBaseQueryKeys.itemDetail(id),
        });
      }
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
    },
  });
};

export const useBatchProcessKnowledgeItems = (knowledgebaseId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation<BatchResult, Error, string[]>({
    mutationKey: ["batch-process-knowledge-items"] as const,
    mutationFn: (ids: string[]) =>
      knowledgeItemWorkspaceControllerBatchProcessV1({
        path: {
          knowledgeBaseId: knowledgebaseId,
          workspace: workspace!.slug,
        },
        body: { ids },
      }).then((res) => (res.data as A)?.data as BatchResult),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
    },
  });
};

// The API takes at most 100 ids per batch request.
const BATCH_MAX_IDS = 100;

/** Run `request` over `ids` in API-sized chunks and merge the results. */
const runChunked = async (
  ids: string[],
  request: (chunk: string[]) => Promise<BatchResult>,
): Promise<BatchResult> => {
  const merged: BatchResult = { succeeded: [], failed: [] };
  for (let i = 0; i < ids.length; i += BATCH_MAX_IDS) {
    const result = await request(ids.slice(i, i + BATCH_MAX_IDS));
    merged.succeeded.push(...result.succeeded);
    merged.failed.push(...result.failed);
  }
  return merged;
};

/** Adds `tags` to every item in `ids`, keeping the tags they already have. */
export const useBatchTagKnowledgeItems = (knowledgebaseId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation<BatchResult, Error, { ids: string[]; tags: string[] }>({
    mutationKey: ["batch-tag-knowledge-items"] as const,
    mutationFn: ({ ids, tags }) =>
      runChunked(ids, (chunk) =>
        knowledgeItemWorkspaceControllerBatchTagV1({
          path: {
            knowledgeBaseId: knowledgebaseId,
            workspace: workspace!.slug,
          },
          body: { ids: chunk, tags },
        }).then((res) => (res.data as A)?.data as BatchResult),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeTagQueryKeys.all,
      });
    },
  });
};

/** Which items to link: listed ids, or everything matching a filter. */
export type KnowledgeItemLinkTarget =
  string[] | { knowledgeBaseId: string; filter: KnowledgeItemFilterRequestDto };

/**
 * Links many knowledge items to one agent. A filter is sent as is, so the API
 * finds and links every match in one request; ids go in chunks of 100.
 */
export const useBatchLinkKnowledgeItemsToChatbot = (chatbotId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation<BatchResult, Error, KnowledgeItemLinkTarget>({
    mutationKey: ["batch-link-knowledge-items", chatbotId] as const,
    mutationFn: (target) => {
      const request = (body: ChatbotKnowledgeItemBatchLinkRequestDto) =>
        chatbotKnowledgeItemWorkspaceControllerBatchLinkV1({
          path: { workspace: workspace!.slug, chatbotId },
          body,
        }).then((res) => (res.data as A)?.data as BatchResult);

      return Array.isArray(target)
        ? runChunked(target, (ids) => request({ ids }))
        : request(target);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: chatbotKnowledgeItemQueryKeys.lists(),
      });
    },
  });
};

export const useDeleteKnowledgeItem = (knowledgebaseId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationKey: ["delete-knowledge-item"] as const,
    mutationFn: (itemId: string) =>
      knowledgeItemWorkspaceControllerDeleteV1({
        path: {
          id: itemId,
          knowledgeBaseId: knowledgebaseId,
          workspace: workspace!.slug,
        },
      }),
    onSuccess: (_, itemId) => {
      queryClient.removeQueries({
        queryKey: knowledgeBaseQueryKeys.itemDetail(itemId),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
    },
  });

  return mutation;
};

export const useCreateKnowledgeItem = (
  knowledgebaseId: string,
  options?: {
    onSuccess?: () => void;
    onError?: (error: unknown) => void;
    onUploadProgress?: (progress: number) => void;
  },
) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationKey: ["create-knowledge-item"] as const,
    mutationFn: async ({
      onUploadProgress = options?.onUploadProgress,
      ...data
    }: KnowledgeItemCreateRequestDto & {
      file?: File;
      /** Per call, for a batch tracking each file's own progress. */
      onUploadProgress?: (progress: number) => void;
    }) => {
      // Endpoint is multipart/form-data — the generated client serializes the
      // plain object into FormData (incl. the File and array tags) via
      // formDataBodySerializer. Do NOT pre-build a FormData or override
      // Content-Type: re-serializing an existing FormData produces an empty
      // body (Object.entries(FormData) === []) and drops the boundary.
      const result = await knowledgeItemWorkspaceControllerCreateV1({
        path: {
          knowledgeBaseId: knowledgebaseId,
          workspace: workspace!.slug,
        },
        body: data as A,
        onUploadProgress: (progressEvent) => {
          if (onUploadProgress && progressEvent.total) {
            const progress = Math.round(
              (progressEvent.loaded / progressEvent.total) * 100,
            );
            onUploadProgress(progress);
          }
        },
      });

      return result;
    },
    ...options,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      if (options?.onSuccess) {
        options.onSuccess();
      }
    },
  });

  return mutation;
};

// Chatbot Knowledge Items - Query Keys
export const chatbotKnowledgeItemQueryKeys = {
  all: () => ["chatbot-knowledge-items"] as const,
  lists: () => ["chatbot-knowledge-items", "list"] as const,
  list: (chatbotId: string, filters?: Record<string, A>) =>
    ["chatbot-knowledge-items", "list", { chatbotId, ...filters }] as const,
};

export const chatbotKnowledgeItemListQueryOptions = (
  workspace: string,
  chatbotId: string,
  filters?: Record<string, A>,
) =>
  queryOptions({
    queryKey: chatbotKnowledgeItemQueryKeys.list(chatbotId, filters),
    queryFn: () =>
      chatbotKnowledgeItemWorkspaceControllerListV1({
        path: { workspace, chatbotId },
        query: filters,
      }).then((res) => res.data as A),
    staleTime: 2 * 60 * 1000,
  });

export const useChatbotKnowledgeItems = (
  chatbotId: string,
  query?: Partial<RequestPaginationDto>,
  options?: { enabled?: boolean },
) => {
  const { workspace } = useWorkspace();
  const { data, isLoading, error, ...rest } = useQuery({
    ...chatbotKnowledgeItemListQueryOptions(workspace!.slug, chatbotId, query),
    ...options,
  });

  return {
    ...rest,
    isLoading,
    error,
    items: data?.data as ChatbotKnowledgeItemResponseDto[] | undefined,
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

export const useLinkKnowledgeItemToChatbot = (
  chatbotId: string,
  options?: MutationOptions<unknown, Error, string>,
) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (knowledgeItemId: string) => {
      return chatbotKnowledgeItemWorkspaceControllerLinkV1({
        path: {
          workspace: workspace!.slug,
          chatbotId,
          knowledgeItemId,
        },
      });
    },
    ...options,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({
        queryKey: chatbotKnowledgeItemQueryKeys.lists(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.lists(),
      });
      queryClient.invalidateQueries({
        queryKey: ["chatbot"],
      });
      if (options?.onSuccess) {
        options.onSuccess(...args);
      }
    },
  });
};

/**
 * Links one knowledge item to several agents (the item create form). One at
 * a time: each link queues a reindex holding the item's links at that moment,
 * so the last one must see them all. A failure doesn't stop the rest; the
 * result says how many failed.
 */
export const useLinkKnowledgeItemToChatbots = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      knowledgeItemId,
      chatbotIds,
    }: {
      knowledgeItemId: string;
      chatbotIds: string[];
    }) => {
      let failed = 0;
      for (const chatbotId of chatbotIds) {
        try {
          await chatbotKnowledgeItemWorkspaceControllerLinkV1({
            path: {
              workspace: workspace!.slug,
              chatbotId,
              knowledgeItemId,
            },
          });
        } catch {
          failed += 1;
        }
      }
      return { failed };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: chatbotKnowledgeItemQueryKeys.lists(),
      });
    },
  });
};

export const useUnlinkKnowledgeItemFromChatbot = (
  chatbotId: string,
  options?: MutationOptions<unknown, Error, string>,
) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (knowledgeItemId: string) => {
      return chatbotKnowledgeItemWorkspaceControllerUnlinkV1({
        path: {
          workspace: workspace!.slug,
          chatbotId,
          knowledgeItemId,
        },
      });
    },
    ...options,
    onSuccess: (...args) => {
      queryClient.invalidateQueries({
        queryKey: chatbotKnowledgeItemQueryKeys.lists(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.lists(),
      });
      queryClient.invalidateQueries({
        queryKey: ["chatbot"],
      });
      if (options?.onSuccess) {
        options.onSuccess(...args);
      }
    },
  });
};

export function useProcessKnowledgeItem() {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      knowledgeBaseId,
      id,
    }: {
      knowledgeBaseId: string;
      id: string;
    }) => {
      const res = await knowledgeItemWorkspaceControllerUpdateV1({
        path: { workspace: workspace!.slug, knowledgeBaseId, id },
        body: { status: "READY" },
      });
      return res.data;
    },
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.itemDetail(id),
      });
    },
  });
}

export type { KnowledgeItemLinkCheckResponseDto };

/**
 * What a pasted shared-file link holds (provider, tabs, rows) or why it
 * can't be read, before the item is created. Off while `url` is empty.
 */
export function useKnowledgeLinkCheck(knowledgeBaseId: string, url: string) {
  const { workspace } = useWorkspace();
  return useQuery({
    queryKey: knowledgeBaseQueryKeys.linkCheck(
      workspace?.slug ?? "",
      knowledgeBaseId,
      url,
    ),
    queryFn: async () => {
      const res = await knowledgeItemWorkspaceControllerLinkCheckV1({
        path: { workspace: workspace!.slug, knowledgeBaseId },
        body: { url },
        throwOnError: true,
      });
      return res.data?.data as KnowledgeItemLinkCheckResponseDto;
    },
    enabled: !!workspace?.slug && !!url,
    staleTime: 30_000,
    retry: false,
  });
}

/** Reads a shared file's item again now (Cập nhật ngay, Thử lại). */
export function useUpdateKnowledgeLink() {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      knowledgeBaseId,
      id,
    }: {
      knowledgeBaseId: string;
      id: string;
    }) => {
      const res = await knowledgeItemWorkspaceControllerUpdateLinkV1({
        path: { workspace: workspace!.slug, knowledgeBaseId, id },
        throwOnError: true,
      });
      return res.data;
    },
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.itemDetail(id),
      });
    },
  });
}

export const useUpdateKnowledgeItem = (
  workspaceSlug: string,
  knowledgeBaseId: string,
  itemId: string,
  options?: MutationOptions<unknown, Error, KnowledgeItemUpdateRequestDto>,
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dto: KnowledgeItemUpdateRequestDto) => {
      return knowledgeItemWorkspaceControllerUpdateV1({
        path: {
          workspace: workspaceSlug,
          knowledgeBaseId,
          id: itemId,
        },
        body: dto,
      });
    },
    ...options,
    onSuccess: (...args) => {
      // Invalidate relevant queries
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.itemDetail(itemId),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.lists(),
      });
      if (options?.onSuccess) {
        options.onSuccess(...args);
      }
    },
  });
};
