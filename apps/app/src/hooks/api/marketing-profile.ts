import { queryKeysFactory } from "@/libs/query-factory";
import {
  marketingPostWorkspaceControllerOccasionV1,
  type MarketingPostOccasionRequestDto,
  marketingProfileWorkspaceControllerDraftV1,
  marketingProfileWorkspaceControllerGetV1,
  marketingProfileWorkspaceControllerOccasionsV1,
  marketingProfileWorkspaceControllerUpdateV1,
  type MarketingOccasionResponseDto,
  type MarketingProfileDraftRequestDto,
  type MarketingProfileGetResponseDto,
  type MarketingProfileUpdateRequestDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { marketingPostKeys } from "./marketing-posts";

export type {
  MarketingOccasionResponseDto,
  MarketingProfileDraftRequestDto,
  MarketingProfileCompetitorResponseDto,
  MarketingProfileGetResponseDto,
  MarketingProfileUpdateRequestDto,
  MarketingProfileVoiceResponseDto,
} from "@repo/client";

export type MarketingProfileSource =
  MarketingProfileGetResponseDto["messages"][number]["source"];

export const marketingProfileKeys = queryKeysFactory("marketing-profile");

const PROFILE_DRAFT_POLL_MS = 3000;

const occasionsKey = (workspace: string) =>
  [...marketingProfileKeys.all, "occasions", workspace] as const;

/** The content profile the Bài đăng tabs show and every AI writer reads. */
export const useMarketingProfile = (workspace: string) => {
  const { data, ...rest } = useQuery({
    queryKey: marketingProfileKeys.detail(workspace),
    // SAFETY: the client throws on errors, and a 200 always carries data.
    queryFn: () =>
      marketingProfileWorkspaceControllerGetV1({ path: { workspace } }).then(
        (res) => res.data.data as MarketingProfileGetResponseDto,
      ),
    enabled: !!workspace,
    // AI soạn hồ sơ runs in the background: follow it until it is done.
    refetchInterval: (query) =>
      query.state.data?.draft?.status === "RUNNING"
        ? PROFILE_DRAFT_POLL_MS
        : false,
  });
  return { ...rest, profile: data };
};

/** AI soạn hồ sơ: starts the background draft of the empty parts. */
export const useStartProfileDraft = (workspace: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarketingProfileDraftRequestDto) =>
      marketingProfileWorkspaceControllerDraftV1({ path: { workspace }, body }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: marketingProfileKeys.all }),
  });
};

/** Saves the parts sent; each replaces the saved one whole. */
export const useUpdateMarketingProfile = (workspace: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarketingProfileUpdateRequestDto) =>
      marketingProfileWorkspaceControllerUpdateV1({
        path: { workspace },
        body,
      }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: marketingProfileKeys.all }),
  });
};

/** Dịp sắp tới: holidays and the shop's own dates in the next 30 days. */
export const useMarketingOccasions = (workspace: string, enabled = true) => {
  const { data, ...rest } = useQuery({
    queryKey: occasionsKey(workspace),
    // SAFETY: the occasions route answers a list of MarketingOccasionResponseDto.
    queryFn: () =>
      marketingProfileWorkspaceControllerOccasionsV1({
        path: { workspace },
      }).then((res) => res.data.data as MarketingOccasionResponseDto[]),
    enabled: !!workspace && enabled,
  });
  return { ...rest, occasions: data ?? [] };
};

/**
 * Nhờ AI viết bài: one post for a Dịp sắp tới date, waiting in Gợi ý.
 * The calendar and the rail's counts both change.
 */
export const useWriteOccasionPost = (workspace: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarketingPostOccasionRequestDto) =>
      marketingPostWorkspaceControllerOccasionV1({ path: { workspace }, body }),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: marketingPostKeys.all }),
        queryClient.invalidateQueries({ queryKey: marketingProfileKeys.all }),
      ]),
  });
};
