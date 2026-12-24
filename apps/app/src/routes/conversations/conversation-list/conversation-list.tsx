import { Button, IconButton, Text } from "@medusajs/ui";
import { useAtom } from "jotai";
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
import { usePendingMergeCustomerIds } from "@/hooks/api/customer-merge-suggestions";
import { useWorkspace } from "@/hooks/api/workspace";
import { ROUTES } from "@/routes";
import {
  CONVERSATION_FILTER_PREFIX,
  ConversationListFilters,
} from "./conversation-list-filters";
import { ConversationListItem } from "./conversation-list-item";
import { ConversationListSkeleton } from "./conversation-list-skeleton";
import { PhoneFilters } from "../conversation-filters/phone-filters";
import { useConversationFilterParams } from "../conversation-filters/use-conversation-filter-params";
import { useFilterOptions } from "../conversation-filters/use-filter-options";
import { filterColumnOpenAtom } from "../state";
import { ArrowPath, SidebarLeft, XMarkMini } from "@medusajs/icons";
import { NoRecords, NoResults } from "@repo/ui/common-components";
import { IconMessages } from "@tabler/icons-react";

const LAST_VIEWED_KEY = "conversations.lastViewedAt";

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

export const ConversationList = () => {
  const { t } = useTranslation();
  const { workspace } = useWorkspace();
  const { id: activeId } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [columnOpen, setColumnOpen] = useAtom(filterColumnOpenAtom);
  const filterParams = useConversationFilterParams();
  const filterOptions = useFilterOptions();

  const p = CONVERSATION_FILTER_PREFIX;
  const statusFilter =
    (searchParams.get(`${p}_status`) as ConversationStatus | null) ?? undefined;
  const chatbotFilter = searchParams.get(`${p}_chatbot`) ?? undefined;
  const accountFilter = searchParams.get(`${p}_account`) ?? undefined;
  // Chờ bạn: the bot is off and a person has to answer.
  const waitingFilter = searchParams.get(`${p}_waiting`) === "1";
  // Đơn chờ chốt and Thiếu kiến thức (the API checks the member may read
  // orders and the agent's knowledge).
  const pendingOrderFilter = searchParams.get(`${p}_pendingOrder`) === "1";
  const openGapFilter = searchParams.get(`${p}_openGap`) === "1";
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
      pendingOrder: pendingOrderFilter || undefined,
      openGap: openGapFilter || undefined,
      tag: tagFilter,
      stage: stageFilter,
    }),
    [
      search,
      statusFilter,
      chatbotFilter,
      accountFilter,
      waitingFilter,
      pendingOrderFilter,
      openGapFilter,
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
    count,
  } = useInfiniteConversations(query);
  const { chatbots } = useChatbots({ perPage: 100 } as never);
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

  // One chatbot answers everywhere in most shops: its name on every row is
  // noise, and so is it while the list shows one agent.
  const showChatbot = !chatbotFilter && (chatbots?.length ?? 0) > 1;
  const isFiltered = !!(
    search ||
    statusFilter ||
    chatbotFilter ||
    accountFilter ||
    waitingFilter ||
    pendingOrderFilter ||
    openGapFilter ||
    tagFilter ||
    stageFilter
  );

  // The header names the list: the picked Lọc nhanh, else Hội thoại.
  const title =
    filterOptions.quick.find((option) => option.id === filterParams.quick)
      ?.label ?? t("conversations.title");
  const pickedSource = [
    ...filterOptions.channels,
    ...filterOptions.agents,
  ].find(
    ({ source }) =>
      filterParams.source?.kind === source.kind &&
      filterParams.source.id === source.id,
  );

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
      <div className="border-ui-border-base flex flex-col gap-y-2 border-b px-4 pb-3 pt-3">
        <div className="flex min-h-8 items-center gap-x-1.5">
          {/* The second column shows from lg up (see ConversationsShell). */}
          <IconButton
            size="small"
            variant="transparent"
            className="text-ui-fg-muted -ml-1.5 hidden lg:inline-flex"
            aria-label={t(
              columnOpen
                ? "conversations.list.column.hide"
                : "conversations.list.column.show",
            )}
            aria-expanded={columnOpen}
            onClick={() => setColumnOpen(!columnOpen)}
          >
            <SidebarLeft />
          </IconButton>
          <Text size="large" weight="plus" className="truncate">
            {title}
          </Text>
          {!isLoading && count > 0 && (
            <Text size="large" className="text-ui-fg-muted tabular-nums">
              {count}
            </Text>
          )}
        </div>
        {/* Folded column: the picked channel or agent stays in sight. */}
        {!columnOpen && pickedSource && (
          <div className="hidden lg:flex">
            <span className="bg-ui-bg-base shadow-borders-base txt-compact-small flex max-w-full items-center gap-x-1 rounded-full py-0.5 pl-2.5 pr-1">
              <span className="truncate">{pickedSource.label}</span>
              <IconButton
                size="2xsmall"
                variant="transparent"
                className="rounded-full"
                aria-label={t("conversations.list.column.clearSource", {
                  name: pickedSource.label,
                })}
                onClick={() => filterParams.toggleSource(null)}
              >
                <XMarkMini />
              </IconButton>
            </span>
          </div>
        )}
        <ConversationListFilters search={search} onSearchChange={setSearch} />
        <PhoneFilters className="lg:hidden" />
      </div>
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
        ) : (
          <ul className="flex flex-col">{conversations.map(renderItem)}</ul>
        )}
      </div>
    </div>
  );
};
