import type { DragEndEvent, DragMoveEvent } from "@dnd-kit/core";
import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import type { CalendarView } from "../../types";

type Post = MarketingPostGetResponseDto;

const WEEK = { weekStartsOn: 1 } as const;

/** A local day as "yyyy-MM-dd", the key posts are filed under. */
export const dayKey = (date: Date) => format(date, "yyyy-MM-dd");

/** Tuần: Monday to Sunday. Tháng: whole weeks from the 1st to the last day. */
export const calendarDays = (view: CalendarView, date: Date): Date[] => {
  const first =
    view === "week"
      ? startOfWeek(date, WEEK)
      : startOfWeek(startOfMonth(date), WEEK);
  const last =
    view === "week" ? endOfWeek(date, WEEK) : endOfWeek(endOfMonth(date), WEEK);
  const days: Date[] = [];
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(day);
  return days;
};

/**
 * The list's scheduledAt filter. The server rounds to whole UTC days, so ask
 * one day wider on each side and let groupByDay keep the shown days.
 */
export const rangeQuery = (days: Date[]) =>
  JSON.stringify({
    $gte: dayKey(addDays(days[0], -1)),
    $lte: dayKey(addDays(days[days.length - 1], 1)),
  });

/** Where a post sits on the calendar: the time it was set to go out. */
export const postDate = (post: Post) =>
  post.scheduledAt ? new Date(post.scheduledAt) : null;

/** Posts by local day, earliest first; drafts have no time and stay out. */
export const groupByDay = (posts: Post[]) => {
  const days = new Map<string, Post[]>();
  [...posts]
    .filter((post) => post.scheduledAt && post.status !== "DRAFT")
    .sort((a, b) => postDate(a)!.getTime() - postDate(b)!.getTime())
    .forEach((post) => {
      const key = dayKey(postDate(post)!);
      days.set(key, [...(days.get(key) ?? []), post]);
    });
  return days;
};

/** One day's posts by hour: a slot holds every post of that hour. */
export const slotPosts = (posts: Post[]) => {
  const slots = new Map<number, Post[]>();
  posts.forEach((post) => {
    const hour = postDate(post)!.getHours();
    slots.set(hour, [...(slots.get(hour) ?? []), post]);
  });
  return [...slots]
    .sort(([a], [b]) => a - b)
    .map(([hour, slotted]) => ({ hour, posts: slotted }));
};

/**
 * Only a post waiting for its time moves. A Gợi ý would be approved by the
 * edit, and one already out (or partly out) can't be moved back.
 */
export const canMove = (post: Post, now = new Date()) =>
  post.status === "SCHEDULED" &&
  !post.targets.some((target) => target.status === "PUBLISHED") &&
  !!post.scheduledAt &&
  new Date(post.scheduledAt).getTime() > now.getTime();

/**
 * The new time: the day dropped on, and in Tuần the hour and quarter too.
 * Tháng keeps the post's own time of day.
 */
export const movedTime = (
  from: Date,
  day: Date,
  hour?: number,
  minute?: number,
) => {
  const next = new Date(day);
  next.setHours(hour ?? from.getHours(), minute ?? from.getMinutes(), 0, 0);
  return next;
};

/** Which quarter of an hour slot a card's top edge sits in, as minutes. */
export const quarterMinute = (offset: number, slotHeight: number) =>
  Math.min(3, Math.max(0, Math.floor((offset / slotHeight) * 4 + 0.25))) * 15;

/** Where a post's position starts in the enter stagger, by time order. */
export const enterOrder = (byDay: Map<string, Post[]>) => {
  const order = new Map<string, number>();
  [...byDay.values()]
    .flat()
    .forEach((post, index) => order.set(post.id, index));
  return order;
};

/** The post's first line with text, as its title on the calendar. */
export const postTitle = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean) ?? "";

/** What a slot (Tuần: day and hour) or a day (Tháng) tells a drop. */
export type DropData = { day: Date; hour?: number };

/** What a dragged post carries. */
export type DragData = { post: MarketingPostGetResponseDto };

/**
 * The time a dragged post would get if let go now: in Tuần the hour under
 * it and the quarter its top edge sits in, in Tháng the day at its own time.
 */
export const dropTime = (event: DragMoveEvent | DragEndEvent) => {
  // SAFETY: CalendarPost registers DragData, the slots and days DropData.
  const post = (event.active.data.current as DragData | undefined)?.post;
  const drop = event.over?.data.current as DropData | undefined;
  if (!post?.scheduledAt || !event.over || !drop) return null;
  const from = new Date(post.scheduledAt);
  if (drop.hour === undefined) return movedTime(from, drop.day);
  const top = event.active.rect.current.translated?.top;
  const minute =
    top === undefined
      ? 0
      : quarterMinute(top - event.over.rect.top, event.over.rect.height);
  return movedTime(from, drop.day, drop.hour, minute);
};
