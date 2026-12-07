import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { UserLink } from "@/components/common";
import { _DataTable } from "@/components/table/data-table";
import { DateCell } from "@repo/ui/table";
import {
  useMarketingPostCounts,
  useMarketingPosts,
  type MarketingPostGetResponseDto,
} from "@/hooks/api/marketing-posts";
import { useDataTable } from "@/hooks/use-data-table";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { CogSixTooth } from "@medusajs/icons";
import { Button, Container, Heading, Tabs } from "@medusajs/ui";
import { useQueryParams } from "@repo/ui/hooks";
import { IconSparkles } from "@tabler/icons-react";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { Link, Outlet, useSearchParams } from "react-router-dom";
import {
  MARKETING_POST_TABS,
  MARKETING_POSTS_PAGE_SIZE,
  MARKETING_POSTS_QUERY_PARAMS,
  type MarketingPostTab,
} from "../constants";
import { PostActions } from "./components/post-actions";
import { PostChannelsCell } from "./components/post-channels-cell";
import { PostStatusCell } from "./components/post-status-cell";
import { PostTitleCell } from "./components/post-title-cell";
import { SuggestionList } from "./components/suggestion-list";
import { isEditable, postTime } from "./utils";

const columnHelper = createColumnHelper<MarketingPostGetResponseDto>();

// Own keys only, so ?tab=toString cannot pick a prototype function.
const isTab = (tab?: string): tab is MarketingPostTab =>
  !!tab && Object.hasOwn(MARKETING_POST_TABS, tab);

/** Bài đăng: every post, where it went and how each account took it. */
export const MarketingPostList = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const raw = useQueryParams(MARKETING_POSTS_QUERY_PARAMS);
  const [, setSearchParams] = useSearchParams();
  const tab: MarketingPostTab = isTab(raw.tab) ? raw.tab : "all";

  const { visible } = useUndoableDelete();
  const {
    posts: allPosts,
    count,
    isLoading,
    isError,
    error,
  } = useMarketingPosts(workspaceSlug, {
    perPage: MARKETING_POSTS_PAGE_SIZE,
    page: raw.page ? Number(raw.page) : 1,
    search: raw.search || undefined,
    status: MARKETING_POST_TABS[tab].join(","),
  });
  const posts = visible(allPosts);
  const { counts } = useMarketingPostCounts(workspaceSlug);

  const columns = useColumns();
  const { table } = useDataTable({
    data: posts,
    columns,
    count,
    enablePagination: true,
    pageSize: MARKETING_POSTS_PAGE_SIZE,
    getRowId: (row) => row.id,
  });

  if (isError) {
    throw error;
  }

  const selectTab = (next: string) =>
    setSearchParams((params) => {
      params.delete("page");
      if (next === "all") params.delete("tab");
      else params.set("tab", next);
      return params;
    });
  const tabCount = (key: MarketingPostTab) =>
    counts
      ? MARKETING_POST_TABS[key].reduce(
          (sum, status) => sum + counts[status],
          0,
        )
      : undefined;

  return (
    <div className="flex flex-col gap-y-3">
      <Helmet>
        <title>{t("marketing.posts.title")} - Ecbot</title>
      </Helmet>
      <Container className="divide-y p-0">
        <div className="flex flex-col gap-y-4 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Heading level="h1">{t("marketing.posts.title")}</Heading>
            <div className="flex items-center gap-x-2">
              <Button size="small" variant="secondary" asChild>
                <Link to="suggest-settings">
                  <CogSixTooth />
                  {t("marketing.suggestSettings.title")}
                </Link>
              </Button>
              <Button size="small" asChild>
                <Link to="new">{t("marketing.compose.title")}</Link>
              </Button>
            </div>
          </div>
          <Tabs value={tab} onValueChange={selectTab}>
            <Tabs.List>
              {(Object.keys(MARKETING_POST_TABS) as MarketingPostTab[]).map(
                (key) => (
                  <Tabs.Trigger key={key} value={key} className="gap-x-1.5">
                    {t(`marketing.posts.tabs.${key}`)}
                    <span className="text-ui-fg-muted tabular-nums">
                      {tabCount(key)}
                    </span>
                  </Tabs.Trigger>
                ),
              )}
            </Tabs.List>
          </Tabs>
        </div>
        {tab === "SUGGESTED" ? (
          <SuggestionList posts={posts} isLoading={isLoading} />
        ) : (
          <_DataTable
            table={table}
            columns={columns}
            count={count}
            pageSize={MARKETING_POSTS_PAGE_SIZE}
            search
            pagination
            isLoading={isLoading}
            queryObject={raw}
            navigateTo={(row) =>
              isEditable(row.original) ? `${row.original.id}/edit` : ""
            }
            noRecords={{
              title: t("marketing.posts.noRecordsTitle"),
              message: t("marketing.posts.noRecordsMessage"),
            }}
          />
        )}
      </Container>
      <Outlet />
    </div>
  );
};

const useColumns = () => {
  const { t } = useTranslation();

  return useMemo(
    () => [
      columnHelper.display({
        id: "post",
        header: () => t("marketing.posts.columns.post"),
        cell: ({ row }) => <PostTitleCell post={row.original} />,
      }),
      columnHelper.display({
        id: "channels",
        header: () => t("marketing.posts.columns.channels"),
        cell: ({ row }) => <PostChannelsCell post={row.original} />,
      }),
      columnHelper.display({
        id: "status",
        header: () => t("fields.status"),
        cell: ({ row }) => <PostStatusCell post={row.original} />,
      }),
      columnHelper.display({
        id: "time",
        header: () => t("marketing.posts.columns.time"),
        cell: ({ row }) => <DateCell date={postTime(row.original)} />,
      }),
      columnHelper.display({
        id: "createdBy",
        header: () => t("fields.createdBy"),
        cell: ({ row }) => {
          const { source, createdBy } = row.original;
          if (source === "SUGGESTION") {
            return (
              <span className="txt-compact-small text-ui-fg-subtle flex items-center gap-x-1.5">
                <IconSparkles className="size-4" />
                {t("marketing.posts.bot")}
              </span>
            );
          }
          return createdBy ? <UserLink {...createdBy} /> : "-";
        },
      }),
      columnHelper.display({
        id: "actions",
        cell: ({ row }) => <PostActions post={row.original} />,
      }),
    ],
    [t],
  );
};
