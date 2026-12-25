import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { useDroppable } from "@dnd-kit/core";
import { clx } from "@medusajs/ui";
import { endOfDay, isSameDay, isSameMonth } from "date-fns";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CalendarPost } from "./calendar-post";
import { DROP_TARGET, MONTH_DAY_POSTS, PAST_HATCH } from "./constants";
import { MorePostsPopover } from "./more-posts-popover";
import { OccasionLabel } from "./occasion-label";
import { dayKey } from "./utils";

type Props = {
  day: Date;
  /** The month on screen: days from the weeks around it are faded. */
  month: Date;
  posts: MarketingPostGetResponseDto[];
  /** Dịp sắp tới names by day (yyyy-MM-dd). */
  occasions: Map<string, string>;
  now: Date;
  enter: Map<string, number> | null;
  settledId: string | null;
  onCompose: (at: Date) => void;
};

/**
 * One day in Tháng: three posts, then "+N bài nữa". A drop keeps the post's
 * time of day; a click on the empty part opens Soạn bài that day.
 */
export const MonthDay: FC<Props> = ({
  day,
  month,
  occasions,
  posts,
  now,
  enter,
  settledId,
  onCompose,
}) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const past = endOfDay(day).getTime() <= now.getTime();
  const today = isSameDay(day, now);
  const { setNodeRef, isOver } = useDroppable({
    id: dayKey(day),
    data: { day },
    disabled: past,
  });
  const shown = posts.slice(0, MONTH_DAY_POSTS);
  const rest = posts.slice(MONTH_DAY_POSTS);

  // Soạn bài at 9 AM, or the next full hour when today is already past it.
  const compose = () => {
    const at = new Date(day);
    at.setHours(9, 0, 0, 0);
    if (at.getTime() <= now.getTime()) {
      at.setTime(now.getTime());
      at.setHours(now.getHours() + 1, 0, 0, 0);
    }
    onCompose(at);
  };

  return (
    <div
      ref={setNodeRef}
      className={clx(
        "border-ui-border-base relative flex min-h-[120px] min-w-0 flex-col gap-y-1 border-r border-b p-1 transition-colors duration-150 ease-out",
        past && PAST_HATCH,
        !past && "hover:bg-ui-bg-base-hover",
        isOver && DROP_TARGET,
      )}
    >
      {!past && (
        <button
          type="button"
          className="absolute inset-0 rounded-none outline-none focus-visible:shadow-borders-focus"
          aria-label={t("marketing.posts.calendar.composeAt", {
            time: formatDate(day, "EEEE d/M"),
          })}
          onClick={compose}
        />
      )}
      <span
        className={clx(
          "txt-compact-xsmall-plus pointer-events-none relative self-start rounded-full px-1.5 tabular-nums",
          today
            ? "bg-ui-fg-interactive text-ui-fg-on-color"
            : isSameMonth(day, month)
              ? "text-ui-fg-base"
              : "text-ui-fg-disabled",
        )}
      >
        {formatDate(day, "d")}
      </span>
      {occasions.has(dayKey(day)) && (
        <span className="relative flex min-w-0">
          <OccasionLabel name={occasions.get(dayKey(day)) ?? ""} />
        </span>
      )}
      {shown.map((post) => (
        <div key={post.id} className="relative">
          <CalendarPost
            post={post}
            size="compact"
            enterIndex={enter?.get(post.id)}
            settle={settledId === post.id}
          />
        </div>
      ))}
      {rest.length > 0 && (
        <MorePostsPopover
          posts={rest}
          label={t("marketing.posts.calendar.more", { count: rest.length })}
          title={formatDate(day, "EEEE d/M")}
          className="relative self-start"
        />
      )}
    </div>
  );
};
