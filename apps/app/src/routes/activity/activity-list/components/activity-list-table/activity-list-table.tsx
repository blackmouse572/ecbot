import { DataTableFilter } from "@/components/table/data-table/data-table-filter/data-table-filter";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useWorkspaceActivities } from "@/hooks/api/workspace-activities";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { Container, Heading } from "@medusajs/ui";
import type { ActivityListResponseDto } from "@repo/client";
import { LoadMoreDivider, NoRecords } from "@repo/ui/common-components";
import { CursorArrowRays } from "@medusajs/icons";
import { differenceInCalendarDays, format } from "date-fns";
import { useTranslation } from "react-i18next";
import { Outlet } from "react-router-dom";
import { useActivityFilters } from "../../hooks/use-activity-filters";
import { useActivityQuery } from "../../hooks/use-activity-query";
import { ActivityItemDefault } from "../activity-item/activity-item-default";

type Day = { key: string; date: Date; rows: ActivityListResponseDto[] };

/** The log comes newest first, so each day is one run of rows. */
const byDay = (rows: ActivityListResponseDto[] = []) =>
  rows.reduce<Day[]>((days, row) => {
    const date = new Date(row.createdAt);
    const key = format(date, "yyyy-MM-dd");
    const last = days.at(-1);
    if (last?.key === key) last.rows.push(row);
    else days.push({ key, date, rows: [row] });
    return days;
  }, []);

/**
 * Nhật ký hoạt động (Doop 09b, 09c): who did what, by day, with Thêm bộ lọc
 * for who did it and what kind of thing. A phone puts each day on a card.
 */
export const ActivityListTable = () => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const filters = useActivityFilters();
  const query = useActivityQuery();
  const {
    activities,
    isError,
    error,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useWorkspaceActivities(query);

  if (isError) {
    throw error;
  }

  const dayLabel = (date: Date) => {
    const days = differenceInCalendarDays(new Date(), date);
    if (days === 0) return t("activities.groups.today");
    if (days === 1) return t("activities.groups.yesterday");
    return formatDate(date, "EEEE, d MMM");
  };

  const days = byDay(activities);
  const phoneFilter = isPhone && (
    <DataTableFilter filters={filters} iconTrigger />
  );

  return (
    <Container className="p-0 max-sm:flex max-sm:flex-col max-sm:gap-y-2 max-sm:bg-transparent max-sm:shadow-none sm:pb-2">
      <div className="flex items-center justify-between gap-x-2 max-sm:contents sm:border-ui-border-base sm:border-b sm:px-6 sm:py-4">
        <Heading level="h1" className="max-sm:sr-only">
          {t("app.nav.activity.header")}
        </Heading>
        {isPhone && !days.length && (
          <div className="ml-auto">{phoneFilter}</div>
        )}
      </div>
      {!isPhone && (
        <div className="border-ui-border-base border-b px-6 py-3">
          <DataTableFilter filters={filters} />
        </div>
      )}

      {activities && !days.length && (
        <NoRecords
          icon={<CursorArrowRays />}
          title={t("activities.empty.title")}
          message={t("activities.empty.message")}
        />
      )}

      {days.map((day, index) => (
        <section
          key={day.key}
          data-testid={`day-${day.key}`}
          className="max-sm:contents"
        >
          <div className="sm:bg-ui-bg-subtle sm:border-ui-border-base flex items-center justify-between gap-x-2 px-1 pt-1 sm:border-b sm:px-6 sm:py-2">
            <h2 className="text-ui-fg-subtle txt-compact-small-plus max-sm:txt-compact-xsmall-plus">
              {dayLabel(day.date)}
            </h2>
            {/* 09c puts the filter in the top bar; a phone has it by the first day. */}
            {index === 0 && phoneFilter}
          </div>
          <ol className="max-sm:bg-ui-bg-base max-sm:shadow-elevation-card-rest flex flex-col gap-y-3 px-3 py-2.5 max-sm:rounded-lg sm:gap-y-3.5 sm:px-8 sm:py-3">
            {day.rows.map((item) => (
              <li
                key={item.id}
                // The line from one face down to the next.
                className="after:bg-ui-border-base relative after:absolute after:-bottom-3 after:left-3.5 after:top-7 after:w-px last:after:hidden sm:after:-bottom-3.5 sm:after:left-4 sm:after:top-8"
              >
                <ActivityItemDefault item={item} timeOnly />
              </li>
            ))}
          </ol>
        </section>
      ))}

      {hasNextPage && (
        <LoadMoreDivider
          className="px-6 sm:mt-1"
          onClick={() => fetchNextPage()}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
        >
          {t("general.loadMore")}
        </LoadMoreDivider>
      )}
      <Outlet />
    </Container>
  );
};
