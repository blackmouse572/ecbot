import { queryKeysFactory } from "@/libs/query-factory";
import {
  marketingAudienceWorkspaceControllerCreateV1,
  marketingAudienceWorkspaceControllerListV1,
  type MarketingSavedAudienceCreateRequestDto,
  type MarketingSavedAudienceGetResponseDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export type {
  MarketingSavedAudienceCreateRequestDto,
  MarketingSavedAudienceGetResponseDto,
} from "@repo/client";

export const marketingSavedAudienceKeys = queryKeysFactory(
  "marketing-saved-audience",
);

/** "Tệp đã lưu": the audiences a shop saved, newest first. */
export const useMarketingSavedAudiences = (
  workspace: string,
  query: { perPage: number },
  { enabled = true }: { enabled?: boolean } = {},
) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingSavedAudienceKeys.list({ workspace, ...query }),
    queryFn: () =>
      marketingAudienceWorkspaceControllerListV1({
        path: { workspace },
        query: { ...query, orderBy: "createdAt", orderDirection: "DESC" },
      }).then((res) => res.data),
    enabled: !!workspace && enabled,
  });

  return {
    ...rest,
    // SAFETY: the list endpoint pages MarketingSavedAudienceGetResponseDto rows.
    audiences:
      (data?.data as MarketingSavedAudienceGetResponseDto[] | undefined) ?? [],
  };
};

export const useCreateMarketingSavedAudience = (workspace: string) => {
  const queryClient = useQueryClient();

  return useMutation({
    // SAFETY: the client throws on errors, and a 200 always carries data.
    mutationFn: (body: MarketingSavedAudienceCreateRequestDto) =>
      marketingAudienceWorkspaceControllerCreateV1({
        path: { workspace },
        body,
      }).then((res) => res.data.data as MarketingSavedAudienceGetResponseDto),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: marketingSavedAudienceKeys.all,
      }),
  });
};
