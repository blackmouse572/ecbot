import { queryKeysFactory } from "@/libs/query-factory";
import {
  marketingPostWorkspaceControllerCountsV1,
  marketingPostWorkspaceControllerCreateV1,
  marketingPostWorkspaceControllerGetSuggestSettingsV1,
  marketingPostWorkspaceControllerGetV1,
  marketingPostWorkspaceControllerImageV1,
  marketingPostWorkspaceControllerListV1,
  marketingPostWorkspaceControllerRemoveV1,
  marketingPostWorkspaceControllerRetryV1,
  marketingPostWorkspaceControllerUpdateSuggestSettingsV1,
  marketingPostWorkspaceControllerUpdateV1,
  marketingPostWorkspaceControllerVariantsV1,
  type MarketingPostCountsResponseDto,
  type MarketingPostGetResponseDto,
  type MarketingPostImageResponseDto,
  type MarketingPostSaveRequestDto,
  type MarketingPostSuggestSettingsRequestDto,
  type MarketingPostSuggestSettingsResponseDto,
  type MarketingPostVariantsRequestDto,
  type MarketingPostWorkspaceControllerListV1Data,
} from "@repo/client";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { patchQueries } from "@/libs/optimistic";

export type {
  MarketingPostCountsResponseDto,
  MarketingPostGetResponseDto,
  MarketingPostSaveRequestDto,
  MarketingPostSuggestSettingsRequestDto,
  MarketingPostSuggestSettingsResponseDto,
  MarketingPostTargetResponseDto,
  MarketingPostVariantsRequestDto,
} from "@repo/client";

export type MarketingPostPlatform =
  MarketingPostVariantsRequestDto["platforms"][number];

export type MarketingPostListParams = NonNullable<
  MarketingPostWorkspaceControllerListV1Data["query"]
>;

export const marketingPostKeys = queryKeysFactory("marketing-post");

/** One page of Bài đăng, with each account's result. */
export const useMarketingPosts = (
  workspace: string,
  params: MarketingPostListParams,
  /** Off while the page shows the calendar instead of the table. */
  enabled = true,
) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingPostKeys.list({ workspace, ...params }),
    queryFn: () =>
      marketingPostWorkspaceControllerListV1({
        path: { workspace },
        query: params,
      }).then((res) => res.data),
    enabled: !!workspace && enabled,
    placeholderData: keepPreviousData,
  });

  return {
    ...rest,
    // SAFETY: the list endpoint pages MarketingPostGetResponseDto rows.
    posts: (data?.data as MarketingPostGetResponseDto[] | undefined) ?? [],
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

/** The API's largest page, and how many pages one calendar range may take. */
const RANGE_PAGE_SIZE = 100;
const RANGE_MAX_PAGES = 20;

/**
 * Every post timed inside one week or month, all pages, earliest first, so a
 * busy shop's calendar is never cut off at one page.
 */
export const useMarketingPostRange = (
  workspace: string,
  scheduledAt: string,
) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingPostKeys.list({ workspace, scheduledAt, range: true }),
    queryFn: async () => {
      const posts: MarketingPostGetResponseDto[] = [];
      for (let page = 1; page <= RANGE_MAX_PAGES; page++) {
        const res = await marketingPostWorkspaceControllerListV1({
          path: { workspace },
          query: {
            scheduledAt,
            page,
            perPage: RANGE_PAGE_SIZE,
            orderBy: "scheduledAt",
            orderDirection: "ASC",
          },
          throwOnError: true,
        });
        // SAFETY: the list endpoint pages MarketingPostGetResponseDto rows.
        posts.push(...(res.data.data as MarketingPostGetResponseDto[]));
        const total = res.data._metadata?.pagination?.total ?? 0;
        if (posts.length >= total) break;
      }
      return posts;
    },
    enabled: !!workspace,
    placeholderData: keepPreviousData,
  });

  return { ...rest, posts: data ?? [] };
};

type PostPage = { data?: MarketingPostGetResponseDto[] };
type PostCache = PostPage | MarketingPostGetResponseDto[];

/** Gives one post a new time in every cached list, pages and ranges alike. */
const withTime = (cache: PostCache, id: string, at: string): PostCache => {
  const move = (posts: MarketingPostGetResponseDto[]) =>
    posts.map((post) => (post.id === id ? { ...post, scheduledAt: at } : post));
  if (Array.isArray(cache)) return move(cache);
  return cache?.data ? { ...cache, data: move(cache.data) } : cache;
};

/**
 * Dời giờ: a post dragged on the calendar moves at once, and moves back if
 * the server refuses. The body is the post as it is, at the new time.
 */
export const useRescheduleMarketingPost = (workspace: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      post,
      body,
    }: {
      post: string;
      body: MarketingPostSaveRequestDto;
    }) =>
      marketingPostWorkspaceControllerUpdateV1({
        path: { workspace, post },
        body,
        throwOnError: true,
      }),
    onMutate: async ({ post, body }) => ({
      rollback: await patchQueries<PostCache>(
        queryClient,
        marketingPostKeys.lists(),
        (cache) => withTime(cache, post, body.publishAt ?? ""),
      ),
    }),
    onError: (_error, _vars, context) => context?.rollback(),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: marketingPostKeys.all }),
  });
};

/** How many posts each tab holds. */
export const useMarketingPostCounts = (workspace: string) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingPostKeys.detail(workspace, { counts: true }),
    // SAFETY: the client throws on errors, and a 200 always carries data.
    queryFn: () =>
      marketingPostWorkspaceControllerCountsV1({ path: { workspace } }).then(
        (res) => res.data.data as MarketingPostCountsResponseDto,
      ),
    enabled: !!workspace,
  });

  return { ...rest, counts: data };
};

const useInvalidatePosts = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: marketingPostKeys.all });
};

/** Thử lại: send again to the accounts that did not get the post. */
export const useRetryMarketingPost = (workspace: string) => {
  const invalidate = useInvalidatePosts();
  return useMutation({
    mutationFn: (post: string) =>
      marketingPostWorkspaceControllerRetryV1({ path: { workspace, post } }),
    onSuccess: invalidate,
  });
};

/** Xoá a post that has not gone out, or remove one from the list. */
export const useDeleteMarketingPost = (workspace: string) => {
  const invalidate = useInvalidatePosts();
  return useMutation({
    mutationFn: (post: string) =>
      marketingPostWorkspaceControllerRemoveV1({ path: { workspace, post } }),
    onSuccess: invalidate,
  });
};

/** One post, for Sửa. */
export const useMarketingPost = (workspace: string, post: string) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingPostKeys.detail(post, { workspace }),
    // SAFETY: the client throws on errors, and a 200 always carries data.
    queryFn: () =>
      marketingPostWorkspaceControllerGetV1({ path: { workspace, post } }).then(
        (res) => res.data.data as MarketingPostGetResponseDto,
      ),
    enabled: !!workspace && !!post,
  });

  return { ...rest, post: data };
};

/** Soạn bài: post now, schedule, or Lưu nháp. */
export const useCreateMarketingPost = (workspace: string) => {
  const invalidate = useInvalidatePosts();
  return useMutation({
    mutationFn: (body: MarketingPostSaveRequestDto) =>
      marketingPostWorkspaceControllerCreateV1({ path: { workspace }, body }),
    onSuccess: invalidate,
  });
};

/** Sửa a post that has not gone out; Duyệt a suggestion. */
export const useUpdateMarketingPost = (workspace: string) => {
  const invalidate = useInvalidatePosts();
  return useMutation({
    mutationFn: ({
      post,
      body,
    }: {
      post: string;
      body: MarketingPostSaveRequestDto;
    }) =>
      marketingPostWorkspaceControllerUpdateV1({
        path: { workspace, post },
        body,
      }),
    onSuccess: invalidate,
  });
};

/** AI writes the post once per channel. */
export const useMarketingPostVariants = (workspace: string) =>
  useMutation({
    // SAFETY: the client throws on errors, and a 200 always carries data.
    mutationFn: (body: MarketingPostVariantsRequestDto) =>
      marketingPostWorkspaceControllerVariantsV1({
        path: { workspace },
        body,
      }).then(
        (res) =>
          (res.data.data as { variants: Record<string, string> }).variants,
      ),
  });

/** Stores one JPEG where every channel can fetch it; resolves to its link. */
export const useUploadMarketingPostImage = (workspace: string) =>
  useMutation({
    // SAFETY: the client throws on errors, and a 200 always carries data.
    mutationFn: (file: Blob) =>
      marketingPostWorkspaceControllerImageV1({
        path: { workspace },
        body: { file },
      }).then((res) => (res.data.data as MarketingPostImageResponseDto).url),
  });

const suggestSettingsKey = (workspace: string) =>
  marketingPostKeys.detail(workspace, { suggestSettings: true });

/** Cài đặt gợi ý. */
export const useMarketingPostSuggestSettings = (workspace: string) => {
  const { data, ...rest } = useQuery({
    queryKey: suggestSettingsKey(workspace),
    // SAFETY: the client throws on errors, and a 200 always carries data.
    queryFn: () =>
      marketingPostWorkspaceControllerGetSuggestSettingsV1({
        path: { workspace },
      }).then(
        (res) => res.data.data as MarketingPostSuggestSettingsResponseDto,
      ),
    enabled: !!workspace,
  });

  return { ...rest, settings: data };
};

export const useUpdateMarketingPostSuggestSettings = (workspace: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarketingPostSuggestSettingsRequestDto) =>
      marketingPostWorkspaceControllerUpdateSuggestSettingsV1({
        path: { workspace },
        body,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: suggestSettingsKey(workspace),
      }),
  });
};
