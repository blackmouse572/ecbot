import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { Text, clx } from "@medusajs/ui";
import { isSameDay } from "date-fns";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { CalendarPostCard } from "./calendar-post-card";
import { PostQuickLook } from "./post-quick-look";
import { dayKey } from "./utils";

type Post = MarketingPostGetResponseDto;

type Props = {
  days: Date[];
  byDay: Map<string, Post[]>;
  now: Date;
};

/**
 * Phones: the week as a strip of days, and the chosen day's posts as a
 * list. Posts open in a bottom sheet (PostQuickLook); times change through Sửa, not drag.
 */
export const PhoneWeek: FC<Props> = ({ days, byDay, now }) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const [picked, setPicked] = useState<string | null>(null);
  const todayKey = days.some((day) => isSameDay(day, now))
    ? dayKey(now)
    : dayKey(days[0]);
  const selected =
    picked && days.some((day) => dayKey(day) === picked) ? picked : todayKey;
  const posts = byDay.get(selected) ?? [];

  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-7 gap-x-1 px-3 py-3">
        {days.map((day) => {
          const key = dayKey(day);
          const active = key === selected;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setPicked(key)}
              className={clx(
                "flex flex-col items-center gap-y-0.5 rounded-lg py-1.5 outline-none transition-colors duration-150 ease-out focus-visible:shadow-borders-focus",
                active
                  ? "bg-ui-bg-interactive text-ui-fg-on-color"
                  : "hover:bg-ui-bg-base-hover text-ui-fg-base",
              )}
            >
              <span className="txt-compact-xsmall capitalize opacity-80">
                {formatDate(day, "EEEEE")}
              </span>
              <span className="txt-compact-small-plus tabular-nums">
                {formatDate(day, "d")}
              </span>
              <span
                className={clx(
                  "size-1 rounded-full",
                  byDay.get(key)?.length
                    ? active
                      ? "bg-ui-fg-on-color"
                      : "bg-ui-fg-interactive"
                    : "bg-transparent",
                )}
              />
            </button>
          );
        })}
      </div>
      <div className="border-ui-border-base flex flex-col gap-y-2 border-t px-3 py-3">
        {posts.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle py-6 text-center">
            {t("marketing.posts.calendar.dayEmpty")}
          </Text>
        ) : (
          posts.map((post) => (
            <PostQuickLook key={post.id} post={post}>
              <button
                type="button"
                className="rounded-md text-left outline-none focus-visible:shadow-borders-focus"
              >
                <CalendarPostCard post={post} size="regular" className="py-2" />
              </button>
            </PostQuickLook>
          ))
        )}
      </div>
    </div>
  );
};
