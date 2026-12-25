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
import {
  Button,
  Container,
  Heading,
  IconButton,
  Tabs,
  Tooltip,
} from "@medusajs/ui";
import { useQueryParams } from "@repo/ui/hooks";
import { IconConfetti, IconSparkles } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo, type SyntheticEvent } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import {
  Link,
  Outlet,
  useNavigate,
  useSearchParams,
  type To,
} from "react-router-dom";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  MARKETING_POST_PARTS,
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
import { CalendarNav } from "./calendar/calendar-nav";
import { PostCalendar } from "./calendar/post-calendar";
import type { PostPart, PostView } from "../types";
import { PostPartTabs } from "./profile/post-part-tabs";
import { ProfilePart } from "./profile/profile-part";
import { UpcomingStrip } from "./calendar/upcoming-strip";
import { OccasionsRail } from "./calendar/occasions-rail";
import { occasionsRailAtom } from "./calendar/state";
import { useCalendarParams } from "./calendar/use-calendar-params";
import { calendarDays } from "./calendar/utils";
import { PHONE_QUERY } from "./calendar/constants";
import { isEditable, postTime } from "./utils";

const columnHelper = createColumnHelper<MarketingPostGetResponseDto>();

// Every tab but "all": no tab picked lists every post.
// SAFETY: Object.keys of a const object lists exactly its own keys.
const LIST_TABS = (
  Object.keys(MARKETING_POST_TABS) as MarketingPostTab[]
).filter((key) => key !== "all");

// Own keys only, so ?tab=toString cannot pick a prototype function.
const isTab = (tab?: string): tab is MarketingPostTab =>
  !!tab && Object.hasOwn(MARKETING_POST_TABS, tab);

const isPart = (part: string | null): part is PostPart =>
  MARKETING_POST_PARTS.some((key) => key === part);

/**
 * Bài đăng: a week or month calendar of every post (Tuần, Tháng), or the
 * table of posts with each account's result (Danh sách). The other top tabs
 * (?part=) show what the AI writes from: Thông điệp, Giọng, Đối thủ.
 */
export const MarketingPostList = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const raw = useQueryParams(MARKETING_POSTS_QUERY_PARAMS);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const calendar = useCalendarParams();
  const { restore } = calendar;
  const phone = useMediaQuery(PHONE_QUERY);
  const views: PostView[] = phone
    ? ["week", "list"]
    : ["week", "month", "list"];
  const view: PostView =
    phone && calendar.view === "month" ? "week" : calendar.view;
  const tab: MarketingPostTab = isTab(raw.tab) ? raw.tab : "all";
  // Dịp sắp tới sits beside the Tuần and Tháng grid on wider screens.
  const [railOpen, setRailOpen] = useAtom(occasionsRailAtom);
  const railFits = !phone && view !== "list";
  const partParam = searchParams.get("part");
  const part: PostPart = isPart(partParam) ? partParam : "calendar";
  const selectPart = (next: PostPart) =>
    setSearchParams((params) => {
      if (next === "calendar") params.delete("part");
      else params.set("part", next);
      return params;
    });

  const { visible } = useUndoableDelete();
  const {
    posts: allPosts,
    count,
    isLoading,
    isError,
    error,
  } = useMarketingPosts(
    workspaceSlug,
    {
      perPage: MARKETING_POSTS_PAGE_SIZE,
      page: raw.page ? Number(raw.page) : 1,
      search: raw.search || undefined,
      status: MARKETING_POST_TABS[tab].join(","),
    },
    part === "calendar" && view === "list",
  );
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
  // Tapping the open tab again clears it, so every post shows (no Tất cả).
  const clearIfOpen = (key: MarketingPostTab) => (event: SyntheticEvent) => {
    if (key !== tab) return;
    // Stops the tab from opening itself again.
    event.preventDefault();
    selectTab("all");
  };
  const waiting = counts?.SUGGESTED ?? 0;
  const suggestions: To = {
    search: (() => {
      const params = new URLSearchParams(searchParams);
      params.delete("page");
      params.set("view", "list");
      params.set("tab", "SUGGESTED");
      return params.toString();
    })(),
  };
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
                <Link to="new" state={restore}>
                  {t("marketing.compose.title")}
                </Link>
              </Button>
            </div>
          </div>
          <PostPartTabs part={part} onChange={selectPart} />
          {part === "calendar" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              {view === "list" ? (
                <Tabs value={tab} onValueChange={selectTab}>
                  <Tabs.List>
                    {LIST_TABS.map((key) => (
                      <Tabs.Trigger
                        key={key}
                        value={key}
                        className="gap-x-1.5"
                        onMouseDown={clearIfOpen(key)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            clearIfOpen(key)(event);
                          }
                        }}
                      >
                        {t(`marketing.posts.tabs.${key}`)}
                        <span className="text-ui-fg-muted tabular-nums">
                          {tabCount(key)}
                        </span>
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>
                </Tabs>
              ) : (
                <CalendarNav
                  view={view}
                  days={calendarDays(view, calendar.date)}
                  date={calendar.date}
                  onStep={calendar.step}
                  onToday={calendar.today}
                />
              )}
              <div className="flex flex-wrap items-center gap-2">
                {view !== "list" && waiting > 0 && (
                  <Button
                    size="small"
                    variant="secondary"
                    className="text-ui-tag-purple-text"
                    asChild
                  >
                    <Link to={suggestions}>
                      <IconSparkles className="text-ui-tag-purple-icon size-4" />
                      {t("marketing.posts.waiting", { count: waiting })}
                    </Link>
                  </Button>
                )}
                {railFits && !railOpen && (
                  <Tooltip content={t("marketing.occasions.open")}>
                    <IconButton
                      size="small"
                      variant="primary"
                      aria-label={t("marketing.occasions.open")}
                      onClick={() => setRailOpen(true)}
                    >
                      <IconConfetti className="text-ui-tag-orange-icon size-4" />
                    </IconButton>
                  </Tooltip>
                )}
                <Tabs
                  value={view}
                  // SAFETY: the triggers below are the only values, all PostView.
                  onValueChange={(next) => calendar.setView(next as PostView)}
                >
                  <Tabs.List>
                    {views.map((key) => (
                      <Tabs.Trigger key={key} value={key}>
                        {t(`marketing.posts.calendar.views.${key}`)}
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>
                </Tabs>
              </div>
            </div>
          )}
        </div>
        {part !== "calendar" ? null : view !== "list" ? (
          <>
            <UpcomingStrip />
            <div className="flex">
              <div className="min-w-0 flex-1">
                <PostCalendar
                  view={view}
                  date={calendar.date}
                  phone={phone}
                  onCompose={(at) =>
                    navigate(`new?at=${encodeURIComponent(at.toISOString())}`, {
                      state: restore,
                    })
                  }
                />
              </div>
              {railFits && railOpen && <OccasionsRail />}
            </div>
          </>
        ) : tab === "SUGGESTED" ? (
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
      {part !== "calendar" && <ProfilePart part={part} />}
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
