import { useMemo } from "react";
import type { BatchResult } from "@/hooks/use-batch-result-toast";
import { queryKeysFactory } from "@/libs/query-factory";
import {
  client as heyApiClient,
  toolWorkspaceControllerListV1,
  toolWorkspaceControllerGetV1,
  toolWorkspaceControllerCreateHttpV1,
  toolWorkspaceControllerCreateMcpV1,
  toolWorkspaceControllerUpdateV1,
  toolWorkspaceControllerBatchDeleteV1,
  toolWorkspaceControllerDeleteV1,
  marketplaceWorkspaceControllerGetCatalogV1,
  marketplaceWorkspaceControllerGetCategoriesV1,
  marketplaceWorkspaceControllerStartInstallV1,
  marketplaceWorkspaceControllerCompleteInstallV1,
  chatbotToolWorkspaceControllerEnableV1,
  chatbotToolWorkspaceControllerListInvocationsV1,
  chatbotToolWorkspaceControllerDisableV1,
  toolWorkspaceControllerActivityV1,
  toolWorkspaceControllerRunsV1,
  chatbotToolWorkspaceControllerUpdateActionsV1,
  type ToolListResponseDto,
  type ToolInvocationResponseDto as ToolRunResponseDto,
  type ToolResponseDto,
  type ToolWorkspaceControllerListV1Response,
  type ToolWorkspaceControllerGetV1Response,
  type MarketplaceWorkspaceControllerGetCatalogV1Response,
  type CreateHttpToolRequestDto,
  type CreateMcpToolRequestDto,
  type UpdateToolRequestDto,
  type InstallMarketplaceRequestDto,
  type CompleteInstallRequestDto,
  type EnableOnChatbotRequestDto,
  type UpdateEnabledActionsRequestDto,
  marketplaceWorkspaceControllerGetToolkitBySlugV1,
  type MarketplaceWorkspaceControllerGetToolkitBySlugV1Response,
  marketplaceWorkspaceControllerGetToolkitAccessV1,
  type ComposioToolkitAccessResponseDto,
} from "@repo/client";

export type { ComposioToolkitAccessResponseDto, ToolRunResponseDto };
import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

// -------------------------------------------------------------------------
// Query key namespaces
// -------------------------------------------------------------------------

export const TOOLS_QUERY_KEY = "tools" as const;
/** Runs per page in the run drawers. */
const TOOL_RUNS_PER_PAGE = 20;
export const toolsQueryKeys = {
  ...queryKeysFactory(TOOLS_QUERY_KEY),
  marketplace: (filters?: Record<string, A>) =>
    [TOOLS_QUERY_KEY, "marketplace", filters] as const,
  chatbotTools: (chatbotId: string) =>
    [TOOLS_QUERY_KEY, "chatbot", chatbotId] as const,
  chatbotInvocations: (chatbotId: string) =>
    [TOOLS_QUERY_KEY, "chatbot", chatbotId, "invocations"] as const,
  activity: (toolId: string) => [TOOLS_QUERY_KEY, "activity", toolId] as const,
  runs: (toolId: string, page: number) =>
    [TOOLS_QUERY_KEY, "runs", toolId, page] as const,
};

// -------------------------------------------------------------------------
// Tool queries
// -------------------------------------------------------------------------

export type ToolListParams = {
  search?: string;
  page?: number;
  perPage?: number;
  orderBy?: string;
  orderDirection?: "ASC" | "DESC";
  kind?: "HTTP" | "MCP";
  status?: "ACTIVE" | "NEEDS_REAUTH" | "EXPIRED" | "REVOKED";
  mcpProvider?: "COMPOSIO" | "ECCHO" | "OPERATOR";
};

export const toolListQueryOptions = (
  workspace: string,
  params?: ToolListParams,
) =>
  queryOptions({
    queryKey: toolsQueryKeys.list({ workspace, ...params }),
    queryFn: () =>
      toolWorkspaceControllerListV1({
        path: { workspace } as never,
        // Cast: generated client doesn't yet know about kind/status/mcpProvider.
        // Re-run `pnpm generate:client` after the API change to update types.
        query: params as A,
      }).then((res) => res.data as A as ToolWorkspaceControllerListV1Response),
    staleTime: 2 * 60 * 1000,
  });

export const toolDetailQueryOptions = (workspace: string, toolId: string) =>
  queryOptions({
    queryKey: toolsQueryKeys.detail(toolId),
    queryFn: () =>
      toolWorkspaceControllerGetV1({
        path: { workspace, toolId } as A,
      }).then((res) => res.data as A as ToolWorkspaceControllerGetV1Response),
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

export const useListTools = (
  workspace: string,
  params?: ToolListParams,
  options?: { enabled?: boolean },
) => {
  const { data, isError, error, ...rest } = useQuery({
    ...toolListQueryOptions(workspace, params),
    ...options,
  });

  return {
    ...rest,
    isError,
    error,
    tools: data?.data as ToolListResponseDto[] | undefined,
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

// One page of tools at a time, for pickers that search on the server and
// load more on scroll.
export const useInfiniteToolList = (workspace: string, search: string) => {
  const perPage = 20;
  const { data, ...rest } = useInfiniteQuery({
    queryKey: toolsQueryKeys.list({ workspace, search, infinite: true }),
    queryFn: ({ pageParam }) =>
      toolWorkspaceControllerListV1({
        path: { workspace } as never,
        query: { search: search || undefined, page: pageParam, perPage } as A,
      }).then((res) => res.data as A as ToolWorkspaceControllerListV1Response),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const totalPage = (last as A)?._metadata?.pagination?.totalPage ?? 1;
      return pages.length < totalPage ? pages.length + 1 : undefined;
    },
    enabled: !!workspace,
    staleTime: 2 * 60 * 1000,
  });

  const tools = useMemo(
    () =>
      (data?.pages.flatMap((page) => page.data) ?? []) as ToolListResponseDto[],
    [data?.pages],
  );
  return { ...rest, tools };
};

export const useGetTool = (
  workspace: string,
  toolId: string,
  options?: { enabled?: boolean },
) => {
  const { data, isError, error, ...rest } = useQuery({
    ...toolDetailQueryOptions(workspace, toolId),
    ...options,
  });

  return {
    ...rest,
    isError,
    error,
    tool: data?.data as ToolResponseDto | undefined,
  };
};

// -------------------------------------------------------------------------
// Tool mutations
// -------------------------------------------------------------------------

export const useCreateHttpTool = (workspace: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["create-http-tool"] as const,
    mutationFn: (body: CreateHttpToolRequestDto) =>
      toolWorkspaceControllerCreateHttpV1({
        path: { workspace } as never,
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    createHttpTool: mutateAsync,
    ...rest,
  };
};

export const useCreateMcpTool = (workspace: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["create-mcp-tool"] as const,
    mutationFn: (body: CreateMcpToolRequestDto) =>
      toolWorkspaceControllerCreateMcpV1({
        path: { workspace } as never,
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    createMcpTool: mutateAsync,
    ...rest,
  };
};

export const useUpdateTool = (workspace: string, toolId: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["update-tool", toolId] as const,
    mutationFn: (body: UpdateToolRequestDto) =>
      toolWorkspaceControllerUpdateV1({
        path: { workspace, toolId } as A,
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.detail(toolId),
      });
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    updateTool: mutateAsync,
    ...rest,
  };
};

export const useBatchDeleteTools = (workspace: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation<BatchResult, Error, string[]>({
    mutationKey: ["batch-delete-tools"] as const,
    mutationFn: (ids: string[]) =>
      toolWorkspaceControllerBatchDeleteV1({
        path: { workspace } as A,
        body: { ids },
      }).then((res) => (res.data as A)?.data as BatchResult),
    onSuccess: (_, ids) => {
      for (const id of ids) {
        queryClient.removeQueries({ queryKey: toolsQueryKeys.detail(id) });
      }
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    batchDeleteTools: mutateAsync,
    ...rest,
  };
};

export const useDeleteTool = (workspace: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["delete-tool"] as const,
    mutationFn: (toolId: string) =>
      toolWorkspaceControllerDeleteV1({
        path: { workspace, toolId } as A,
      }),
    onSuccess: (_, toolId) => {
      queryClient.removeQueries({ queryKey: toolsQueryKeys.detail(toolId) });
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    deleteTool: mutateAsync,
    ...rest,
  };
};

// -------------------------------------------------------------------------
// Marketplace
// -------------------------------------------------------------------------

export const marketplaceCatalogQueryOptions = (
  workspace: string,
  filters?: {
    category?: string;
    search?: string;
    page?: number;
    perPage?: number;
  },
) =>
  queryOptions({
    queryKey: toolsQueryKeys.marketplace(filters),
    queryFn: () =>
      marketplaceWorkspaceControllerGetCatalogV1({
        path: { workspace } as never,
        query: {
          category: filters?.category ?? "",
          search: filters?.search ?? "",
          page: filters?.page ?? 1,
          perPage: filters?.perPage ?? 24,
        } as A,
      }).then(
        (res) =>
          res.data as A as MarketplaceWorkspaceControllerGetCatalogV1Response,
      ),
    staleTime: 5 * 60 * 1000,
  });

export const useMarketplaceCatalog = (
  workspace: string,
  filters?: {
    category?: string;
    search?: string;
    page?: number;
    perPage?: number;
  },
  options?: { enabled?: boolean },
) => {
  const { data, isError, error, ...rest } = useQuery({
    ...marketplaceCatalogQueryOptions(workspace, filters),
    ...options,
  });

  return {
    ...rest,
    isError,
    error,
    catalog: data?.data as A,
    total: (data?._metadata?.pagination?.total as number) ?? 0,
    totalPage: (data?._metadata?.pagination?.totalPage as number) ?? 1,
  };
};

export const useStartInstall = (workspace: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["start-install-marketplace"] as const,
    mutationFn: (body: InstallMarketplaceRequestDto) =>
      marketplaceWorkspaceControllerStartInstallV1({
        path: { workspace },
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    startInstall: mutateAsync,
    ...rest,
  };
};

export const marketplaceCategoriesQueryOptions = (workspace: string) =>
  queryOptions({
    queryKey: [TOOLS_QUERY_KEY, "marketplace", "categories"] as const,
    queryFn: () =>
      marketplaceWorkspaceControllerGetCategoriesV1({
        path: { workspace } as never,
      }).then((res) => res.data as A),
    staleTime: 60 * 60 * 1000,
  });

export const useMarketplaceCategories = (
  workspace: string,
  options?: { enabled?: boolean },
) => {
  const { data, isLoading, isError, ...rest } = useQuery({
    ...marketplaceCategoriesQueryOptions(workspace),
    ...options,
  });

  return {
    ...rest,
    isLoading,
    isError,
    categories: ((data as A)?.data ?? []) as { id: string; name: string }[],
  };
};

export type ComposioToolkitDetail = {
  slug: string;
  name: string;
  enabled: boolean;
  composio_managed_auth_schemes: string[];
  is_local_toolkit: boolean;
  auth_guide_url?: string;
  base_url?: string;
  meta: {
    created_at: string;
    updated_at: string;
    description: string;
    logo: string;
    app_url: string;
    categories: { name: string; slug: string }[];
    triggers_count: number;
    tools_count: number;
    version: string;
    available_versions: string[];
  };
};

export const toolkitDetailQueryOptions = (workspace: string, slug: string) =>
  queryOptions({
    queryKey: [TOOLS_QUERY_KEY, "toolkit", slug] as const,
    queryFn: () =>
      marketplaceWorkspaceControllerGetToolkitBySlugV1({
        path: { workspace, slug } as never,
      }).then(
        (res) =>
          res.data as A as MarketplaceWorkspaceControllerGetToolkitBySlugV1Response,
      ),
    staleTime: 60 * 60 * 1000,
  });

// What a toolkit can do and the access its sign-in asks for, shown before
// install (#189).
export const useGetToolkitAccess = (
  workspace: string,
  slug: string,
  options?: { enabled?: boolean },
) => {
  const { data, ...rest } = useQuery({
    queryKey: [TOOLS_QUERY_KEY, "toolkit", slug, "access"] as const,
    queryFn: () =>
      marketplaceWorkspaceControllerGetToolkitAccessV1({
        path: { workspace, slug } as never,
      }).then(
        (res) =>
          (res.data as A)?.data as ComposioToolkitAccessResponseDto | undefined,
      ),
    staleTime: 60 * 60 * 1000,
    ...options,
  });
  return { ...rest, access: data };
};

export const useGetToolkitDetail = (
  workspace: string,
  slug: string,
  options?: { enabled?: boolean },
) => {
  const { data, ...rest } = useQuery({
    ...toolkitDetailQueryOptions(workspace, slug),
    ...options,
  });
  return {
    ...rest,
    toolkit: data?.data,
  };
};

// Composio toolkit slug is only exposed via the untyped `source` bag
// (e.g. { toolkit: "gmail" }) — there's no typed field for it on the DTO.
export const getToolkitSlug = (
  item?: Pick<ToolResponseDto | ToolListResponseDto, "source">,
) => {
  const toolkit = item?.source?.toolkit;
  return typeof toolkit === "string" ? toolkit : undefined;
};

// Resolves a saved tool's logo via its Composio toolkit, if any (HTTP tools
// and MCP tools with no resolvable toolkit fall back to undefined logo).
export const useToolLogo = (
  workspace: string,
  item?: Pick<ToolResponseDto | ToolListResponseDto, "source">,
) => {
  const toolkitSlug = getToolkitSlug(item);
  const { toolkit, isLoading } = useGetToolkitDetail(
    workspace,
    toolkitSlug ?? "",
    { enabled: !!toolkitSlug },
  );

  return {
    logo: toolkit?.meta.logo,
    isLoading: !!toolkitSlug && isLoading,
  };
};

export const useReauth = (workspace: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["reauth-marketplace", workspace] as const,
    mutationFn: (body: { toolId: string; callbackUrl: string }) =>
      heyApiClient.post({
        url: "/api/v1/workspace/{workspace}/tool/marketplace/reauth",
        path: { workspace },
        body,
        security: [
          { scheme: "bearer", type: "http" },
          { name: "x-api-key", type: "apiKey" },
        ],
        responseType: "json",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: toolsQueryKeys.lists() });
    },
  });

  return { reauth: mutateAsync, ...rest };
};

export const useCompleteInstall = (workspace: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["complete-install-marketplace"] as const,
    mutationFn: (body: CompleteInstallRequestDto) =>
      marketplaceWorkspaceControllerCompleteInstallV1({
        path: { workspace } as never,
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    completeInstall: mutateAsync,
    ...rest,
  };
};

// -------------------------------------------------------------------------
// Chatbot <-> Tool wiring
// -------------------------------------------------------------------------

export const useEnableToolOnChatbot = (
  workspace: string,
  chatbotId: string,
) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["enable-tool-on-chatbot", chatbotId] as const,
    mutationFn: ({
      toolId,
      body,
    }: {
      toolId: string;
      body: EnableOnChatbotRequestDto;
    }) =>
      chatbotToolWorkspaceControllerEnableV1({
        path: { workspace, chatbotId, toolId } as A,
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.chatbotTools(chatbotId),
      });
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    enableToolOnChatbot: mutateAsync,
    ...rest,
  };
};

export const useDisableToolOnChatbot = (
  workspace: string,
  chatbotId: string,
) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["disable-tool-on-chatbot", chatbotId] as const,
    mutationFn: (toolId: string) =>
      chatbotToolWorkspaceControllerDisableV1({
        path: { workspace, chatbotId, toolId } as A,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.chatbotTools(chatbotId),
      });
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.lists(),
      });
    },
  });

  return {
    disableToolOnChatbot: mutateAsync,
    ...rest,
  };
};

/** The tool page's run counts over 7 days and the agents that have it on. */
export const useToolActivity = (workspace: string, toolId: string) => {
  const { data, ...rest } = useQuery({
    queryKey: toolsQueryKeys.activity(toolId),
    queryFn: () =>
      toolWorkspaceControllerActivityV1({
        path: { workspace, toolId } as never,
      }).then((res) => res.data?.data),
    enabled: !!toolId,
  });

  return { ...rest, activity: data };
};

/** One page of the tool's runs, newest first; keeps the last page on screen
 * while the next one loads. */
export const useToolRuns = (
  workspace: string,
  toolId: string,
  page: number,
  perPage: number,
) => {
  const { data, ...rest } = useQuery({
    queryKey: toolsQueryKeys.runs(toolId, page),
    queryFn: () =>
      toolWorkspaceControllerRunsV1({
        path: { workspace, toolId } as never,
        query: { page, perPage },
      }).then((res) => res.data),
    enabled: !!toolId,
    placeholderData: (previous) => previous,
  });

  return {
    ...rest,
    // The paging envelope types its rows loosely; they are tool runs.
    runs: (data?.data ?? []) as ToolRunResponseDto[],
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

/** Turns the tool on or off for one agent, from the tool's own page. */
export const useSetToolOnChatbot = (workspace: string, toolId: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ chatbotId, on }: { chatbotId: string; on: boolean }) =>
      on
        ? chatbotToolWorkspaceControllerEnableV1({
            path: { workspace, chatbotId, toolId } as A,
            body: {},
          })
        : chatbotToolWorkspaceControllerDisableV1({
            path: { workspace, chatbotId, toolId } as A,
          }),
    onSuccess: (_, { chatbotId }) => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.activity(toolId),
      });
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.chatbotTools(chatbotId),
      });
      queryClient.invalidateQueries({ queryKey: toolsQueryKeys.lists() });
    },
  });
};

// -------------------------------------------------------------------------
// Tool invocations (per-chatbot log viewer)
// -------------------------------------------------------------------------

/** Rows of one page from a paged tool-run list, and the next page if any. */
const runPage = (body?: {
  data?: unknown;
  _metadata?: { pagination?: { totalPage?: number; total?: number } };
}) => ({
  // The paging envelope types its rows loosely; they are tool runs.
  runs: (body?.data ?? []) as ToolRunResponseDto[],
  total: body?._metadata?.pagination?.total ?? 0,
  totalPage: body?._metadata?.pagination?.totalPage ?? 1,
});

const nextRunPage = (
  last: ReturnType<typeof runPage>,
  pages: ReturnType<typeof runPage>[],
) => (pages.length < last.totalPage ? pages.length + 1 : undefined);

const flattenRuns = (pages?: ReturnType<typeof runPage>[]) => ({
  runs: pages?.flatMap((page) => page.runs) ?? [],
  total: pages?.[0]?.total ?? 0,
});

/** An agent's tool runs, newest first, loading the next page on demand. */
export const useChatbotToolRuns = (
  workspace: string,
  chatbotId: string,
  options?: { enabled?: boolean },
) => {
  const { data, ...rest } = useInfiniteQuery({
    queryKey: toolsQueryKeys.chatbotInvocations(chatbotId),
    queryFn: ({ pageParam }) =>
      chatbotToolWorkspaceControllerListInvocationsV1({
        path: { workspace, chatbotId } as A,
        query: { page: pageParam, perPage: TOOL_RUNS_PER_PAGE },
      }).then((res) => runPage(res.data)),
    initialPageParam: 1,
    getNextPageParam: nextRunPage,
    enabled: options?.enabled ?? true,
  });

  return { ...rest, ...flattenRuns(data?.pages) };
};

/** A tool's runs, newest first, loading the next page on demand. */
export const useInfiniteToolRuns = (
  workspace: string,
  toolId: string,
  options?: { enabled?: boolean },
) => {
  const { data, ...rest } = useInfiniteQuery({
    queryKey: [...toolsQueryKeys.runs(toolId, 0), "infinite"],
    queryFn: ({ pageParam }) =>
      toolWorkspaceControllerRunsV1({
        path: { workspace, toolId } as never,
        query: { page: pageParam, perPage: TOOL_RUNS_PER_PAGE },
      }).then((res) => runPage(res.data)),
    initialPageParam: 1,
    getNextPageParam: nextRunPage,
    enabled: !!toolId && (options?.enabled ?? true),
  });

  return { ...rest, ...flattenRuns(data?.pages) };
};

// -------------------------------------------------------------------------
// Chatbot tool list (per-chatbot enabled tools)
// -------------------------------------------------------------------------

/**
 * Mirrors apps/api ChatbotToolListResponseDto. Kept inline until the generated
 * @repo/client picks it up via `pnpm generate:client`.
 */
export interface ChatbotToolListItem {
  id: string;
  kind: "HTTP" | "MCP";
  name: string;
  description?: string;
  status: string;
  enabledActions: string[] | null;
}

async function fetchChatbotTools(
  workspace: string,
  chatbotId: string,
): Promise<{ data: ChatbotToolListItem[] }> {
  const res = await heyApiClient.get({
    url: "/api/v1/workspace/{workspace}/chatbot/{chatbotId}/tool",
    path: { workspace, chatbotId },
    security: [
      { scheme: "bearer", type: "http" },
      { name: "x-api-key", type: "apiKey" },
    ],
    responseType: "json",
  });
  return (res.data ?? { data: [] }) as { data: ChatbotToolListItem[] };
}

export const useListChatbotTools = (
  workspace: string,
  chatbotId: string,
  options?: { enabled?: boolean },
) => {
  const { data, ...rest } = useQuery({
    queryKey: toolsQueryKeys.chatbotTools(chatbotId),
    queryFn: () => fetchChatbotTools(workspace, chatbotId),
    staleTime: 30 * 1000,
    enabled: options?.enabled,
  });
  return {
    ...rest,
    tools: data?.data ?? [],
  };
};

export const useRediscoverTool = (workspace: string, toolId: string) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["rediscover-tool", toolId] as const,
    mutationFn: () =>
      heyApiClient.post({
        url: "/api/v1/workspace/{workspace}/tool/{toolId}/discover",
        path: { workspace, toolId },
        security: [
          { scheme: "bearer", type: "http" },
          { name: "x-api-key", type: "apiKey" },
        ],
        responseType: "json",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.detail(toolId),
      });
    },
  });

  return { rediscover: mutateAsync, ...rest };
};

// -------------------------------------------------------------------------
// Tool test (HTTP)
// -------------------------------------------------------------------------

export interface ToolTestResult {
  status: "SUCCESS" | "ERROR" | "TIMEOUT";
  result?: unknown;
  errorMessage?: string;
  durationMs: number;
}

export const useTestSavedTool = (workspace: string, toolId: string) => {
  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["test-saved-tool", toolId] as const,
    mutationFn: (args: Record<string, unknown>) =>
      heyApiClient.post({
        url: "/api/v1/workspace/{workspace}/tool/{toolId}/test",
        path: { workspace, toolId },
        body: { args },
        security: [
          { scheme: "bearer", type: "http" },
          { name: "x-api-key", type: "apiKey" },
        ],
        responseType: "json",
      }),
  });
  return { testTool: mutateAsync, ...rest };
};

export const useTestInlineTool = (workspace: string) => {
  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["test-inline-tool", workspace] as const,
    mutationFn: (body: Record<string, unknown>) =>
      heyApiClient.post({
        url: "/api/v1/workspace/{workspace}/tool/test",
        path: { workspace },
        body,
        security: [
          { scheme: "bearer", type: "http" },
          { name: "x-api-key", type: "apiKey" },
        ],
        responseType: "json",
      }),
  });
  return { testTool: mutateAsync, ...rest };
};

export const useUpdateEnabledActions = (
  workspace: string,
  chatbotId: string,
  toolId: string,
) => {
  const queryClient = useQueryClient();

  const { mutateAsync, ...rest } = useMutation({
    mutationKey: ["update-enabled-actions", chatbotId, toolId] as const,
    mutationFn: (body: UpdateEnabledActionsRequestDto) =>
      chatbotToolWorkspaceControllerUpdateActionsV1({
        path: { workspace, chatbotId, toolId } as A,
        body,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.chatbotTools(chatbotId),
      });
      queryClient.invalidateQueries({
        queryKey: toolsQueryKeys.detail(toolId),
      });
    },
  });

  return {
    updateEnabledActions: mutateAsync,
    ...rest,
  };
};
