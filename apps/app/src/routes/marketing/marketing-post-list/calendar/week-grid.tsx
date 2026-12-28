import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { clx } from "@medusajs/ui";
import { ScrollArea } from "@repo/ui/components";
import { isSameDay } from "date-fns";
import { useEffect, useRef, type FC } from "react";
import { FIRST_SHOWN_HOUR, HOUR_HEIGHT } from "./constants";
import { OccasionLabel } from "./occasion-label";
import { WeekSlot } from "./week-slot";
import { dayKey, slotPosts } from "./utils";

type Props = {
  days: Date[];
  byDay: Map<string, MarketingPostGetResponseDto[]>;
  /** Dịp sắp tới names by day (yyyy-MM-dd). */
  occasions: Map<string, string>;
  now: Date;
  enter: Map<string, number> | null;
  settledId: string | null;
  onCompose: (at: Date) => void;
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/**
 * Tuần: seven days side by side, an hour per row, the now line across
 * today. It opens scrolled to the morning; the day row stays on top.
 */
export const WeekGrid: FC<Props> = ({
  days,
  byDay,
  occasions,
  now,
  enter,
  settledId,
  onCompose,
}) => {
  const { formatDate } = useDate();
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scroller.current) {
      scroller.current.scrollTop = FIRST_SHOWN_HOUR * HOUR_HEIGHT;
    }
  }, []);

  return (
    <div className="isolate flex flex-col">
      <div className="border-ui-border-base grid grid-cols-[56px_repeat(7,minmax(0,1fr))] border-b">
        <span />
        {days.map((day) => {
          const today = isSameDay(day, now);
          return (
            <div
              key={dayKey(day)}
              className="border-ui-border-base flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-1 border-l px-2 py-2"
            >
              <span className="txt-compact-xsmall text-ui-fg-subtle capitalize">
                {formatDate(day, "EEE")}
              </span>
              <span
                className={clx(
                  "txt-compact-small-plus tabular-nums",
                  today
                    ? "bg-ui-fg-interactive text-ui-fg-on-color rounded-full px-1.5"
                    : "text-ui-fg-base",
                )}
              >
                {formatDate(day, "d")}
              </span>
              {occasions.has(dayKey(day)) && (
                <OccasionLabel name={occasions.get(dayKey(day)) ?? ""} />
              )}
            </div>
          );
        })}
      </div>
      {/* The overlay bar takes no width, so the columns stay under their day. */}
      <ScrollArea
        viewportRef={scroller}
        className="h-[min(640px,calc(100dvh-320px))] min-h-80"
      >
        <div className="grid grid-cols-[56px_repeat(7,minmax(0,1fr))]">
          <div>
            {HOURS.map((hour) => (
              <div
                key={hour}
                style={{ height: HOUR_HEIGHT }}
                className="txt-compact-xsmall text-ui-fg-muted pr-2 text-right tabular-nums"
              >
                {hour > 0 && `${String(hour).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>
          {days.map((day) => {
            const slots = new Map(
              slotPosts(byDay.get(dayKey(day)) ?? []).map((slot) => [
                slot.hour,
                slot.posts,
              ]),
            );
            const today = isSameDay(day, now);
            return (
              <div
                key={dayKey(day)}
                className="border-ui-border-base relative border-l"
              >
                {HOURS.map((hour) => (
                  <WeekSlot
                    key={hour}
                    day={day}
                    hour={hour}
                    posts={slots.get(hour) ?? []}
                    now={now}
                    enter={enter}
                    settledId={settledId}
                    onCompose={onCompose}
                  />
                ))}
                {today && (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 z-10 flex items-center"
                    style={{
                      top:
                        (now.getHours() + now.getMinutes() / 60) * HOUR_HEIGHT,
                    }}
                  >
                    <span className="bg-ui-tag-red-icon -ml-1 size-2 rounded-full" />
                    <span className="bg-ui-tag-red-icon h-px flex-1" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );
};
