import { Button, Select, Text } from "@medusajs/ui";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FeatureArt } from "@/components/guide";
import { useParams, useSearchParams } from "react-router-dom";
import {
  CONVERSATION_LIST_HEAD_SLACK_PX,
  useInfiniteConversations,
  type ConversationGetResponseDto,
  type ConversationStatus,
} from "@/hooks/api/conversations";
import { useChatbots } from "@/hooks/api/chatbot";
import { useFeatureFlags } from "@/hooks/api/feature-flags";
import { useAbility } from "@repo/auth";
import { useAccounts } from "@/hooks/api/accounts";
import { usePendingMergeCustomerIds } from "@/hooks/api/customer-merge-suggestions";
import { useWorkspace } from "@/hooks/api/workspace";
import { ROUTES } from "@/routes";
import {
  CONVERSATION_FILTER_PREFIX,
  CONVERSATION_WAITING_PARAM,
  ConversationListFilters,
  type GroupBy,
} from "./conversation-list-filters";
import { ConversationListItem } from "./conversation-list-item";
import { ConversationListSkeleton } from "./conversation-list-skeleton";
import { WaitingChip } from "./waiting-chip";
import { ArrowPath } from "@medusajs/icons";
import { NoRecords, NoResults } from "@repo/ui/common-components";
import { IconMessages } from "@tabler/icons-react";

const LAST_VIEWED_KEY = "conversations.lastViewedAt";
const GROUP_BY_KEY = "conversations.groupBy";
const GROUP_OPTIONS: GroupBy[] = ["none", "account", "chatbot"];

// The list unmounts on small screens while a thread is open; keep where the
// reader was so going back lands on the same row.
let savedScroll = { key: "", top: 0 };

const readLastViewed = (id: string): number => {
  try {
    const raw = localStorage.getItem(`${LAST_VIEWED_KEY}.${id}`);
    return raw ? parseInt(raw, 10) : 0;
  } catch {
    return 0;
  }
};

const readGroupBy = (): GroupBy => {
  try {
    const raw = localStorage.getItem(GROUP_BY_KEY);
    return raw === "account" || raw === "chatbot" ? raw : "none";
  } catch {
    return "none";
  }
};

export const ConversationList = () => {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const { id: activeId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [groupBy, setGroupBy] = useState<GroupBy>(readGroupBy);

  const handleGroupByChange = (value: GroupBy) => {
    setGroupBy(value);
    try {
      localStorage.setItem(GROUP_BY_KEY, value);
    } catch {
      /* ignore persistence failures */
    }
  };

  const p = CONVERSATION_FILTER_PREFIX;
  const statusFilter =
    (searchParams.get(`${p}_status`) as ConversationStatus | null) ?? undefined;
  const chatbotFilter = searchParams.get(`${p}_chatbot`) ?? undefined;
  const accountFilter = searchParams.get(`${p}_account`) ?? undefined;
  // Chờ bạn: the bot is off and a person has to answer.
  const waitingFilter =
    searchParams.get(`${p}_${CONVERSATION_WAITING_PARAM}`) === "1";
  // Tag and stage in the URL are ignored while their filters are hidden: both
  // need read CUSTOMER, and stage also the Marketing flag.
  const canReadCustomers = useAbility().can("read", "CUSTOMER");
  const { flags } = useFeatureFlags();
  const tagFilter =
    (canReadCustomers && searchParams.get(`${p}_tag`)) || undefined;
  const stageFilter =
    (canReadCustomers && flags.marketing && searchParams.get(`${p}_stage`)) ||
    undefined;

  const query = useMemo(
    () => ({
      search: search || undefined,
      orderBy: "lastMessageAt",
      orderDirection: "DESC" as const,
      status: statusFilter ? [statusFilter] : undefined,
      chatbot: chatbotFilter || undefined,
      account: accountFilter || undefined,
      botEnabled: waitingFilter ? false : undefined,
      tag: tagFilter,
      stage: stageFilter,
    }),
    [
      search,
      statusFilter,
      chatbotFilter,
      accountFilter,
      waitingFilter,
      tagFilter,
      stageFilter,
    ],
  );

  const {
    conversations,
    refetch,
    isRefetching,
    isLoading,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    collapseToNewestPage,
  } = useInfiniteConversations(query);
  const { chatbots } = useChatbots({ perPage: 100 } as never);
  const { accounts } = useAccounts({ perPage: 100 } as never);
  const { customerIds: pendingMergeCustomerIds } = usePendingMergeCustomerIds();
  const basePath = `/${workspace?.slug}/${ROUTES.Conversations}`;
  const scrollRef = useRef<HTMLDivElement>(null);
  const restoredRef = useRef(false);

  useLayoutEffect(() => {
    if (restoredRef.current || isLoading || !scrollRef.current) return;
    restoredRef.current = true;
    if (savedScroll.key === basePath) {
      scrollRef.current.scrollTop = savedScroll.top;
    }
  }, [isLoading, basePath]);

  // One chatbot answers everywhere in most shops: its name on every row is noise.
  const showChatbot = groupBy !== "chatbot" && (chatbots?.length ?? 0) > 1;
  const isFiltered = !!(
    search ||
    statusFilter ||
    chatbotFilter ||
    accountFilter ||
    waitingFilter ||
    tagFilter ||
    stageFilter
  );

  const groups = useMemo(() => {
    if (groupBy === "none") return null;
    const map = new Map<
      string,
      { label: string; items: ConversationGetResponseDto[] }
    >();
    for (const c of conversations) {
      const entity = (groupBy === "chatbot" ? c.chatbot : c.account) as
        { id?: string; name?: string } | undefined;
      const key = entity?.id ?? "__none__";
      const label = entity?.name ?? t("conversations.list.groupBy.unassigned");
      if (!map.has(key)) map.set(key, { label, items: [] });
      map.get(key)!.items.push(c);
    }
    return Array.from(map.values());
  }, [conversations, groupBy, t]);

  const renderItem = (c: ConversationGetResponseDto) => {
    const handoffMs = (c as A).handoffAt
      ? new Date((c as A).handoffAt).getTime()
      : 0;
    const hasNewHandoff =
      (c as A).botEnabled === false &&
      handoffMs > 0 &&
      handoffMs > readLastViewed(c.id);
    const customerId = (c as A).customerId as string | undefined;
    const hasMergeSuggestion =
      !!customerId && pendingMergeCustomerIds.has(customerId);
    return (
      <li key={c.id}>
        <ConversationListItem
          conversation={c}
          basePath={basePath}
          isActive={activeId === c.id}
          hasNewHandoff={hasNewHandoff}
          showChatbot={showChatbot}
          hasMergeSuggestion={hasMergeSuggestion}
        />
      </li>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
        <Text size="large" weight="plus">
          {t("conversations.title")}
        </Text>
        <Select
          size="small"
          value={groupBy}
          onValueChange={(v) => handleGroupByChange(v as GroupBy)}
        >
          <Select.Trigger className="w-auto min-w-[130px]">
            <Select.Value
              placeholder={t("conversations.list.filter.groupBy")}
            />
          </Select.Trigger>
          <Select.Content>
            {GROUP_OPTIONS.map((opt) => (
              <Select.Item key={opt} value={opt}>
                {t(`conversations.list.groupBy.${opt}`)}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </div>
      <ConversationListFilters
        search={search}
        onSearchChange={setSearch}
        chatbots={chatbots ?? []}
        accounts={accounts ?? []}
        quickFilters={<WaitingChip />}
      />
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          if (restoredRef.current) {
            savedScroll = { key: basePath, top: el.scrollTop };
          }
          // Back at the head: drop the older pages (out of view anyway) so the
          // poll runs again on the newest one instead of staying off for the
          // rest of the session.
          if (el.scrollTop <= CONVERSATION_LIST_HEAD_SLACK_PX) {
            collapseToNewestPage();
          }
          // Near the end: the next page keeps the whole inbox reachable.
          if (
            hasNextPage &&
            !isFetchingNextPage &&
            el.scrollHeight - el.scrollTop - el.clientHeight < 240
          ) {
            void fetchNextPage();
          }
        }}
      >
        {isLoading ? (
          <ConversationListSkeleton />
        ) : isError ? (
          <div className="text-ui-fg-error gap-2 flex flex-col items-center justify-center h-full">
            <p>{t("conversations.errors.loadFailed")}</p>
            <Button
              variant="secondary"
              size="small"
              className="ml-4"
              onClick={() => refetch()}
              disabled={isRefetching}
            >
              <ArrowPath />
              {t("actions.tryAgain")}
            </Button>
          </div>
        ) : conversations.length === 0 && isFiltered ? (
          <NoResults className="h-full p-6" />
        ) : conversations.length === 0 ? (
          <NoRecords
            className="h-full"
            title={t("conversations.list.empty")}
            message={t("conversations.list.emptyMessage")}
            action={{
              to: `/${workspace?.slug}/${ROUTES.Accounts}`,
              label: t("customers.list.connectChannel"),
            }}
            illustration={
              <FeatureArt feature="conversations" icon={<IconMessages />} />
            }
          />
        ) : groups ? (
          groups.map((group) => (
            <div key={group.label}>
              <div className="bg-ui-bg-base border-ui-border-base sticky top-0 flex items-center justify-between border-b px-4 py-1.5">
                <Text size="xsmall" weight="plus" className="text-ui-fg-subtle">
                  {group.label}
                </Text>
                <Text size="xsmall" className="text-ui-fg-muted">
                  {group.items.length}
                </Text>
              </div>
              <ul className="flex flex-col">{group.items.map(renderItem)}</ul>
            </div>
          ))
        ) : (
          <ul className="flex flex-col">{conversations.map(renderItem)}</ul>
        )}
      </div>
    </div>
  );
};
