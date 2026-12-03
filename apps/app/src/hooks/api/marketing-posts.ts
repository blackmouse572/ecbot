import { queryKeysFactory } from "@/libs/query-factory";
import {
  marketingPostWorkspaceControllerCountsV1,
  marketingPostWorkspaceControllerListV1,
  marketingPostWorkspaceControllerRemoveV1,
  marketingPostWorkspaceControllerRetryV1,
  type MarketingPostCountsResponseDto,
  type MarketingPostGetResponseDto,
  type MarketingPostWorkspaceControllerListV1Data,
} from "@repo/client";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export type {
  MarketingPostCountsResponseDto,
  MarketingPostGetResponseDto,
  MarketingPostTargetResponseDto,
} from "@repo/client";

export type MarketingPostListParams = NonNullable<
  MarketingPostWorkspaceControllerListV1Data["query"]
>;

export const marketingPostKeys = queryKeysFactory("marketing-post");

/** One page of Bài đăng, with each account's result. */
export const useMarketingPosts = (
  workspace: string,
  params: MarketingPostListParams,
) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingPostKeys.list({ workspace, ...params }),
    queryFn: () =>
      marketingPostWorkspaceControllerListV1({
        path: { workspace },
        query: params,
      }).then((res) => res.data),
    enabled: !!workspace,
    placeholderData: keepPreviousData,
  });

  return {
    ...rest,
    // SAFETY: the list endpoint pages MarketingPostGetResponseDto rows.
    posts: (data?.data as MarketingPostGetResponseDto[] | undefined) ?? [],
    count: data?._metadata?.pagination?.total ?? 0,
  };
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
