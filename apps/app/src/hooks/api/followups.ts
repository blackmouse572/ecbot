import {
  followupWorkspaceControllerCancelV1,
  followupWorkspaceControllerListV1,
  type FollowupListResponseDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patchQueries } from "@/libs/optimistic";
import { useWorkspace } from "./workspace";

export type { FollowupListResponseDto };

export const FOLLOWUP_QUERY_KEY = "followup" as const;

export type FollowupListQuery = {
  page?: number;
  perPage?: number;
  chatbot?: string;
  search?: string;
  status?: string;
};

export const followupQueryKeys = {
  all: [FOLLOWUP_QUERY_KEY] as const,
  list: (query?: Record<string, unknown>) =>
    [FOLLOWUP_QUERY_KEY, "list", { query }] as const,
  byConversation: (conversationId: string) =>
    [FOLLOWUP_QUERY_KEY, "byConversation", conversationId] as const,
  byCustomer: (customerId: string) =>
    [FOLLOWUP_QUERY_KEY, "byCustomer", customerId] as const,
};

export const useFollowups = (query?: FollowupListQuery) => {
  const { workspace } = useWorkspace();
  const { data, ...rest } = useQuery({
    queryKey: followupQueryKeys.list(query),
    queryFn: () =>
      followupWorkspaceControllerListV1({
        query,
        path: { workspace: workspace!.slug },
      }).then((r) => r.data),
    enabled: !!workspace?.slug,
    // "Xem thêm" asks for a longer page; keep the rows on screen meanwhile.
    placeholderData: (previous) => previous,
  });
  return {
    ...rest,
    // The generated paging type leaves rows untyped.
    followups: (data?.data ?? []) as FollowupListResponseDto[],
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

// Same as the API's PENDING_FOLLOWUP_STATUSES: Cloud Tasks retries a FAILED
// delivery, so it can still go out and can still be cancelled.
const PENDING_STATUSES: FollowupListResponseDto["status"][] = [
  "SCHEDULED",
  "FAILED",
];

/** Follow-ups that can still go out, soonest first. */
export const pendingFollowups = (rows: FollowupListResponseDto[]) =>
  rows
    .filter((f) => PENDING_STATUSES.includes(f.status))
    .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));

/** Reminders still to send in the conversation, soonest first. */
export const useConversationFollowups = (conversationId: string) => {
  const { workspace } = useWorkspace();
  const { data, ...rest } = useQuery({
    queryKey: followupQueryKeys.byConversation(conversationId),
    queryFn: () =>
      followupWorkspaceControllerListV1({
        query: { conversationId, perPage: 100 },
        path: { workspace: workspace!.slug },
      }).then((r) => r.data),
    select: (page) => pendingFollowups(page?.data ?? []),
    enabled: !!workspace?.slug && !!conversationId,
  });
  return { ...rest, followups: data ?? [] };
};

/** Reminders still to send, across every conversation of the customer. */
export const useCustomerFollowups = (customerId: string) => {
  const { workspace } = useWorkspace();
  const { data, ...rest } = useQuery({
    queryKey: followupQueryKeys.byCustomer(customerId),
    queryFn: () =>
      followupWorkspaceControllerListV1({
        query: { customer: customerId, status: "SCHEDULED", perPage: 100 },
        path: { workspace: workspace!.slug },
      }).then((r) => r.data),
    enabled: !!workspace?.slug && !!customerId,
  });
  return {
    ...rest,
    followups: (data?.data ?? []) as FollowupListResponseDto[],
  };
};

export const useCancelFollowup = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      followupWorkspaceControllerCancelV1({
        path: { workspace: workspace!.slug, id },
        throwOnError: true,
      }),
    // The reminder leaves every list at once; a failed cancel brings it back.
    onMutate: async (id) => ({
      rollback: await patchQueries<{ data?: FollowupListResponseDto[] }>(
        queryClient,
        followupQueryKeys.all,
        (page) =>
          page?.data
            ? { ...page, data: page.data.filter((f) => f.followupId !== id) }
            : page,
      ),
    }),
    onError: (_error, _id, context) => context?.rollback(),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: followupQueryKeys.all }),
  });
};
