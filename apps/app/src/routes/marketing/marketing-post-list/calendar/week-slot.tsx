import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { useDroppable } from "@dnd-kit/core";
import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CalendarPost } from "./calendar-post";
import { DROP_TARGET, HOUR_HEIGHT, PAST_HATCH } from "./constants";
import { MorePostsPopover } from "./more-posts-popover";
import { dayKey } from "./utils";

type Props = {
  day: Date;
  hour: number;
  posts: MarketingPostGetResponseDto[];
  now: Date;
  enter: Map<string, number> | null;
  settledId: string | null;
  onCompose: (at: Date) => void;
};

/**
 * One hour of one day in Tuần. It shows its first post and "+N" for the
 * rest, takes drops while the hour has not passed, and a click on its empty
 * part opens Soạn bài at that hour.
 */
export const WeekSlot: FC<Props> = ({
  day,
  hour,
  posts,
  now,
  enter,
  settledId,
  onCompose,
}) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const start = new Date(day);
  start.setHours(hour, 0, 0, 0);
  const end = new Date(start);
  end.setHours(hour + 1);
  const past = end.getTime() <= now.getTime();
  const { setNodeRef, isOver } = useDroppable({
    id: `${dayKey(day)}|${hour}`,
    data: { day, hour },
    disabled: past,
  });
  const [first, ...rest] = posts;

  // Soạn bài at the hour, or the next quarter hour when it is this hour.
  const compose = () => {
    const at = new Date(Math.max(start.getTime(), now.getTime()));
    at.setMinutes(Math.ceil(at.getMinutes() / 15) * 15, 0, 0);
    onCompose(at);
  };

  return (
    <div
      ref={setNodeRef}
      style={{ height: HOUR_HEIGHT }}
      className={clx(
        "border-ui-border-base flex items-stretch gap-x-0.5 border-b p-0.5 transition-colors duration-150 ease-out",
        past && PAST_HATCH,
        !past && !first && "hover:bg-ui-bg-base-hover",
        isOver && DROP_TARGET,
      )}
    >
      {!past && !first && (
        <button
          type="button"
          className="h-full w-full rounded-md outline-none focus-visible:shadow-borders-focus"
          aria-label={t("marketing.posts.calendar.composeAt", {
            time: formatDate(start, "EEEE d/M, HH:mm"),
          })}
          onClick={compose}
        />
      )}
      {first && (
        <div className="min-w-0 flex-1">
          <CalendarPost
            post={first}
            size="regular"
            enterIndex={enter?.get(first.id)}
            settle={settledId === first.id}
          />
        </div>
      )}
      {rest.length > 0 && (
        <MorePostsPopover
          posts={rest}
          label={`+${rest.length}`}
          title={formatDate(start, "EEEE d/M, HH:mm")}
          className="shrink-0 self-start"
        />
      )}
    </div>
  );
};
