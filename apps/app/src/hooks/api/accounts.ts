import { analytics } from "@/analytics/analytics";
import { analyticsChannel } from "@/analytics/analytics-events";
import { isOAuthPlatform } from "@/hooks/use-oauth-login";
import type { BatchResult } from "@/hooks/use-batch-result-toast";
import { queryKeysFactory } from "@/libs/query-factory";
import { toast } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import {
  accountControllerBatchDeleteSyncV1,
  accountControllerDeleteSyncV1,
  accountControllerFindUnlinkedAccountsV1,
  accountControllerGetChannelQuotaV1,
  accountControllerGetDetailV1,
  accountControllerLinkConfirmV1,
  accountControllerLinkPreviewV1,
  accountControllerLinkV1,
  accountControllerListV1,
  accountControllerProvisionApiChannelV1,
  accountControllerProvisionWebsiteWidgetV1,
  accountControllerRotateApiChannelSecretV1,
  accountControllerUpdateAllowedOriginsV1,
  accountControllerChooseTelegramPostChatV1,
  accountControllerUpdateCallbackUrlV1,
  accountControllerUpdateRepliesPausedV1,
  accountKakaoControllerKakaoSkillV1,
  accountKakaoControllerProvisionKakaoV1,
  historyImportWorkspaceControllerStartV1,
  type AccountChannelQuotaResponseDto,
  type AccountControllerFindUnlinkedAccountsV1Data,
  type AccountControllerFindUnlinkedAccountsV1Responses,
  type AccountControllerListV1Data,
  type AccountControllerListV1Response,
  type AccountGetDetailResponseDto,
  type HistoryImportStartRequestDto,
  type AccountLinkConfirmRequestDto,
  type AccountLinkPreviewRequestDto,
  type AccountLinkPreviewResponseDto,
  type AccountLinkRequestDto,
  type AccountLinkResponseDto,
  type AccountKakaoSkillResponseDto,
  type AccountProvisionApiChannelRequestDto,
  type AccountProvisionKakaoRequestDto,
  type AccountProvisionApiChannelResponseDto,
  type AccountProvisionWebsiteWidgetRequestDto,
  type AccountProvisionWebsiteWidgetResponseDto,
  type AccountUpdateAllowedOriginsResponseDto,
  type AccountUpdateCallbackUrlResponseDto,
  type AccountListResponseDto,
} from "@repo/client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type Query,
  type UseQueryOptions,
} from "@tanstack/react-query";
import { useWorkspaceParams } from "../use-workspace-params";
import { chatbotQueryKeys } from "./chatbot-query-keys";
import { useWorkspace } from "./workspace";

/** Shared by every read hook below that just forwards `useQuery`'s options. */
type AccountQueryOptions = Omit<UseQueryOptions, "queryFn" | "queryKey">;

type CachedAccountDetail = { data?: AccountGetDetailResponseDto };
type CachedAccountList = { data?: AccountListResponseDto[] };

export const ACCOUNT_QUERY_KEY = "accounts" as const;
const accountBaseKeys = queryKeysFactory(ACCOUNT_QUERY_KEY);

export const accountQueryKeys = {
  ...accountBaseKeys,
  listUnlinked: (filters?: Record<string, A>) =>
    [...accountBaseKeys.lists(), "unlinked", { query: filters ?? {} }] as const,
  // Under lists(), so every connect and delete that refreshes the channel
  // lists refreshes the count too.
  channelQuota: (workspaceId: string) =>
    [...accountBaseKeys.lists(), "channel-quota", workspaceId] as const,
  // The account id sits where detail keys keep it, so unlinking the channel
  // (accountDetailFilter) also drops this secret-bearing URL from the cache.
  kakaoSkillUrl: (accountId: string) =>
    [...accountBaseKeys.details(), accountId, "kakao-skill-url"] as const,
};

/**
 * Detail pages are cached under the URL's id, which is the channel's slug when
 * the person came from the list, while mutations know the channel by its
 * uuid. Matching on either keeps a write from missing the page that shows it.
 */
const accountDetailFilter = (accountId: string) => ({
  queryKey: accountQueryKeys.details(),
  predicate: (query: Query) =>
    query.queryKey[2] === accountId ||
    (query.state.data as CachedAccountDetail | undefined)?.data?.id ===
      accountId,
});

export const accountsQueryOptions = (
  workspaceId: string,
  query?: Record<string, A>,
) =>
  queryOptions({
    queryKey: accountQueryKeys.list(query),
    queryFn: () =>
      accountControllerListV1({
        query,
        params: { workspace: workspaceId },
        path: { workspace: workspaceId },
      }).then((res) => res.data as unknown as AccountControllerListV1Response),
  });

export const useAccounts = (
  query?: Partial<AccountControllerListV1Data["query"]>,
  options?: Partial<ReturnType<typeof accountsQueryOptions>>,
) => {
  const { workspace } = useWorkspace();

  const { data, isError, error, ...rest } = useQuery({
    ...options,
    ...accountsQueryOptions(workspace!.id, query),
  });

  return {
    ...rest,
    isError,
    error,
    accounts: data?.data as AccountListResponseDto[] | undefined,
    count: data?._metadata?.pagination?.total ?? 0,
  };
};

/**
 * Whether the workspace's plan has room for another channel. `full` stays
 * false while loading or on error, so the server keeps the final say.
 */
export const useChannelQuota = () => {
  const { workspace } = useWorkspace();
  const workspaceId = workspace?.id ?? "";
  const { data } = useQuery({
    queryKey: accountQueryKeys.channelQuota(workspaceId),
    queryFn: () =>
      accountControllerGetChannelQuotaV1({
        path: { workspace: workspaceId },
      }).then(
        (res) =>
          (res.data as A)?.data as AccountChannelQuotaResponseDto | undefined,
      ),
    enabled: !!workspaceId,
  });
  const limit = data?.limit ?? null;
  return { full: limit !== null && (data?.used ?? 0) >= limit, limit };
};

export const accountQueryOptions = (
  id: string,
  workspaceId: string,
  options?: AccountQueryOptions,
) =>
  queryOptions({
    ...options,
    queryKey: accountQueryKeys.detail(id),
    queryFn: () =>
      accountControllerGetDetailV1({
        path: { workspace: workspaceId, accountId: id },
      }).then((res) => res.data),
  });
export const useAccount = (id: string, options?: AccountQueryOptions) => {
  const { workspace } = useWorkspace();
  const queryConfig = accountQueryOptions(id, workspace!.id, options);
  const { data, isError, error, ...rest } = useQuery<A, Error, A>(queryConfig);

  return {
    ...rest,
    isError,
    error,
    account: data?.data as AccountGetDetailResponseDto | undefined,
  };
};

type UnlinkedAccountsQuery = Partial<
  AccountControllerFindUnlinkedAccountsV1Data["query"]
>;

const fetchUnlinkedAccounts = async (
  workspaceId: string,
  query?: Record<string, A>,
) => {
  const res = await accountControllerFindUnlinkedAccountsV1({
    params: { workspace: workspaceId },
    path: { workspace: workspaceId },
    query,
  });

  return res.data as unknown as
    AccountControllerFindUnlinkedAccountsV1Responses[200] | undefined;
};

export function unLinkAccountQueryOptions(
  workspaceId: string,
  query?: Record<string, A>,
  options?: Record<string, unknown>,
) {
  const base = queryOptions({
    queryKey: accountQueryKeys.listUnlinked(query),
    queryFn: () => fetchUnlinkedAccounts(workspaceId, query),
  });

  return { ...options, ...base };
}

export function useUnlinkAccounts(
  query?: UnlinkedAccountsQuery,
  options?: Partial<ReturnType<typeof unLinkAccountQueryOptions>>,
) {
  const { workspace } = useWorkspace();
  const queryConfig = unLinkAccountQueryOptions(workspace!.id, query, options);
  const { data, isError, error, ...rest } = useQuery({
    ...options,
    ...queryConfig,
  });

  return {
    ...rest,
    isError,
    error,
    accounts: data?.data as AccountListResponseDto[] | undefined,
    count: data?._metadata?.pagination?.total ?? 0,
  };
}

export type {
  AccountLinkCandidateResponseDto,
  AccountLinkPreviewResponseDto,
  AccountLinkResponseDto,
} from "@repo/client";

/**
 * Exchanges a Facebook or WhatsApp sign-in for the channels it offers,
 * without connecting any; confirm the picked ones with
 * `useConfirmAccountLink`.
 */
export const usePreviewAccountLink = () => {
  const { workspace } = useWorkspace();
  return useMutation({
    mutationFn: (data: AccountLinkPreviewRequestDto) =>
      accountControllerLinkPreviewV1({
        body: data,
        path: { workspace: workspace?.id || "" },
        throwOnError: true,
      }).then((res) => (res.data as A).data as AccountLinkPreviewResponseDto),
  });
};

/** Connects the channels picked from a previewed sign-in. */
export const useConfirmAccountLink = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AccountLinkConfirmRequestDto) =>
      accountControllerLinkConfirmV1({
        body: data,
        path: { workspace: workspace?.id || "" },
        throwOnError: true,
      }).then((res) => (res.data as A).data as AccountLinkResponseDto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: accountQueryKeys.channelQuota(workspace?.id ?? ""),
      });
    },
  });
};

export const useLinkAccount = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    onMutate: (data: AccountLinkRequestDto) => {
      // OAuth channels counted their start when the sign-in popup opened.
      if (!isOAuthPlatform(data.platform))
        analytics.capture("channel_connect_started", {
          channel: analyticsChannel(data.platform),
        });
    },
    mutationFn: (data: AccountLinkRequestDto) =>
      accountControllerLinkV1({
        body: data,
        path: {
          workspace: workspace?.id || "",
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: accountQueryKeys.lists(),
      });
    },
  });
};

/** Start importing a channel's old messages from the last `days` days. */
export const useStartHistoryImport = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      accountId,
      days,
    }: HistoryImportStartRequestDto & { accountId: string }) =>
      historyImportWorkspaceControllerStartV1({
        body: { days },
        path: { workspace: workspace?.id || "", accountId },
      }),
    onSuccess: (_, { accountId }) => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.lists() });
      queryClient.invalidateQueries(accountDetailFilter(accountId));
    },
  });
};

/**
 * Create an API channel and mint its callback signing secret.
 *
 * Not `useLinkAccount`: that path hands a third party's authorization `code` to
 * the server. Here the direction is reversed — the server mints the credential
 * and returns it once, so the caller must surface it immediately (see the
 * chatbot share dialog for the same shape).
 */
export const useProvisionApiChannel = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    onMutate: () => {
      analytics.capture("channel_connect_started", { channel: "api_channel" });
    },
    mutationFn: (data: AccountProvisionApiChannelRequestDto) =>
      accountControllerProvisionApiChannelV1({
        body: data,
        path: { workspace: workspace?.id || "" },
      }).then(
        (res) => (res.data as A)?.data as AccountProvisionApiChannelResponseDto,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.lists() });
    },
  });
};

/** Replace an API channel's signing secret. The account key is unchanged. */
export const useRotateApiChannelSecret = () => {
  const { workspace } = useWorkspace();
  return useMutation({
    mutationFn: (accountId: string) =>
      accountControllerRotateApiChannelSecretV1({
        path: { workspace: workspace?.id || "", accountId },
      }).then(
        (res) => (res.data as A)?.data as AccountProvisionApiChannelResponseDto,
      ),
  });
};

/** Change where an API channel's replies are POSTed. The account key is unchanged. */
export const useUpdateApiChannelCallbackUrl = (accountId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (callbackUrl: string) =>
      accountControllerUpdateCallbackUrlV1({
        body: { callbackUrl },
        path: { workspace: workspace?.id || "", accountId },
      }).then(
        (res) => (res.data as A)?.data as AccountUpdateCallbackUrlResponseDto,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries(accountDetailFilter(accountId));
    },
  });
};

/** Replace a website widget's allowed embed origins. The widget key is unchanged. */
/** `privacyPolicyUrl`: omit to keep, null to clear. */
type WebsiteWidgetSettings = {
  allowedOrigins: string[];
  privacyPolicyUrl?: string | null;
};

export const useUpdateWebsiteWidgetAllowedOrigins = (accountId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: WebsiteWidgetSettings) =>
      accountControllerUpdateAllowedOriginsV1({
        body,
        path: { workspace: workspace?.id || "", accountId },
      }).then(
        (res) =>
          (res.data as A)?.data as AccountUpdateAllowedOriginsResponseDto,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries(accountDetailFilter(accountId));
    },
  });
};

/** Telegram bot: the channel Bài đăng goes to, one the bot can post in. */
export const useChooseTelegramPostChat = (accountId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (chatId: string) =>
      accountControllerChooseTelegramPostChatV1({
        body: { chatId },
        path: { workspace: workspace?.id || "", accountId },
      }).then((res) => (res.data as A)?.data as AccountGetDetailResponseDto),
    onSuccess: () => {
      queryClient.invalidateQueries(accountDetailFilter(accountId));
    },
  });
};

/**
 * Switch the bot off (or back on) for one channel; messages still arrive.
 * The switch flips at once in the detail and list caches, and goes back with
 * a message when the server refuses.
 */
export const useUpdateRepliesPaused = (accountId: string) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const detail = accountDetailFilter(accountId);
  const listsKey = accountQueryKeys.lists();

  return useMutation({
    mutationFn: (repliesPaused: boolean) =>
      accountControllerUpdateRepliesPausedV1({
        body: { repliesPaused },
        path: { workspace: workspace?.id || "", accountId },
      }).then((res) => (res.data as A)?.data as AccountGetDetailResponseDto),
    onMutate: async (repliesPaused) => {
      // A poll that lands after the click would put the old value back.
      await queryClient.cancelQueries(detail);
      await queryClient.cancelQueries({ queryKey: listsKey });

      const prevDetails =
        queryClient.getQueriesData<CachedAccountDetail>(detail);
      const prevLists = queryClient.getQueriesData<CachedAccountList>({
        queryKey: listsKey,
      });

      queryClient.setQueriesData<CachedAccountDetail>(detail, (old) =>
        old?.data ? { ...old, data: { ...old.data, repliesPaused } } : old,
      );
      queryClient.setQueriesData<CachedAccountList>(
        { queryKey: listsKey },
        (old) =>
          Array.isArray(old?.data)
            ? {
                ...old,
                data: old.data.map((account) =>
                  account.id === accountId
                    ? { ...account, repliesPaused }
                    : account,
                ),
              }
            : old,
      );

      return { prevDetails, prevLists };
    },
    onError: (_err, _repliesPaused, ctx) => {
      [...(ctx?.prevDetails ?? []), ...(ctx?.prevLists ?? [])].forEach(
        ([key, data]) => queryClient.setQueryData(key, data),
      );
      toast.error(t("accounts.details.repliesToggleFailed"));
    },
    onSettled: () => {
      queryClient.invalidateQueries(detail);
      queryClient.invalidateQueries({ queryKey: listsKey });
    },
  });
};

/**
 * Create an embeddable website widget. Unlike the API channel there is no
 * secret — the widget key ships in the page source (ADR-0014).
 */
export const useProvisionWebsiteWidget = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    onMutate: () => {
      analytics.capture("channel_connect_started", {
        channel: "website_widget",
      });
    },
    mutationFn: (data: AccountProvisionWebsiteWidgetRequestDto) =>
      accountControllerProvisionWebsiteWidgetV1({
        body: data,
        path: { workspace: workspace?.id || "" },
      }).then(
        (res) =>
          (res.data as A)?.data as AccountProvisionWebsiteWidgetResponseDto,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.lists() });
    },
  });
};

/**
 * Create a KakaoTalk channel. The server mints the skill URL the owner pastes
 * into their chatbot in Kakao i Open Builder; it carries a secret.
 */
export const useProvisionKakao = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    onMutate: () => {
      analytics.capture("channel_connect_started", {
        channel: "kakao_channel",
      });
    },
    mutationFn: (data: AccountProvisionKakaoRequestDto) =>
      accountKakaoControllerProvisionKakaoV1({
        body: data,
        path: { workspace: workspace?.id || "" },
      }).then((res) => (res.data as A)?.data as AccountKakaoSkillResponseDto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: accountQueryKeys.lists() });
    },
  });
};

/** A KakaoTalk channel's skill URL, read again from its detail page. */
export const useKakaoSkillUrl = (accountId: string, enabled = true) => {
  const { workspace } = useWorkspace();
  const workspaceId = workspace?.id ?? "";
  return useQuery({
    queryKey: accountQueryKeys.kakaoSkillUrl(accountId),
    queryFn: () =>
      accountKakaoControllerKakaoSkillV1({
        path: { workspace: workspaceId, accountId },
        throwOnError: true,
      }).then((res) => (res.data as A)?.data as AccountKakaoSkillResponseDto),
    enabled: enabled && !!workspaceId && !!accountId,
  });
};

export const useBatchUnlinkAccounts = () => {
  const { workspaceSlug } = useWorkspaceParams();
  const queryClient = useQueryClient();
  return useMutation<BatchResult, Error, string[]>({
    mutationFn: (ids: string[]) =>
      accountControllerBatchDeleteSyncV1({
        path: { workspace: workspaceSlug || "" },
        body: { ids },
      }).then((res) => (res.data as A)?.data as BatchResult),
    onSuccess: (_, ids) => {
      for (const id of ids) {
        queryClient.removeQueries(accountDetailFilter(id));
      }
      queryClient.invalidateQueries({
        queryKey: accountQueryKeys.lists(),
      });
      // Agents list their linked channels, and unlinking detaches it from them.
      queryClient.invalidateQueries({ queryKey: chatbotQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: chatbotQueryKeys.details() });
    },
  });
};

export const useUnLinkAccount = () => {
  const { workspaceSlug } = useWorkspaceParams();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: string) =>
      accountControllerDeleteSyncV1({
        path: {
          accountId: data,
          workspace: workspaceSlug || "",
        },
      }),
    onSuccess: (_, accountId) => {
      queryClient.removeQueries(accountDetailFilter(accountId));
      queryClient.invalidateQueries({
        queryKey: accountQueryKeys.lists(),
      });
      // Agents list their linked channels, and unlinking detaches it from them.
      queryClient.invalidateQueries({ queryKey: chatbotQueryKeys.lists() });
      queryClient.invalidateQueries({ queryKey: chatbotQueryKeys.details() });
    },
  });
};
