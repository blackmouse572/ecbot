import { useMarketingPostRange } from "@/hooks/api/marketing-posts";
import { useMarketingOccasions } from "@/hooks/api/marketing-profile";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { EASE_OUT } from "@/libs/motion";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { toast } from "@medusajs/ui";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { MOVE_MARGIN_MS, REDUCED_FADE, STEP_SLIDE } from "./constants";
import { DragPreview } from "./drag-preview";
import { dropTime, type DragData } from "./utils";
import { MonthGrid } from "./month-grid";
import { PhoneWeek } from "./phone-week";
import type { CalendarView } from "../../types";
import { useMovePost } from "./use-move-post";
import {
  calendarDays,
  dayKey,
  enterOrder,
  groupByDay,
  rangeQuery,
} from "./utils";
import { WeekGrid } from "./week-grid";

type Props = {
  view: CalendarView;
  /** Any day of the week or month to show. */
  date: Date;
  /** Phones get the day strip and list instead of the grid. */
  phone: boolean;
  onCompose: (at: Date) => void;
};

/** The clock the grid hatches the past by and draws the now line from. */
const useNow = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
};

/**
 * Bài đăng as a calendar: every post of the week or month at its time, Gợi ý
 * as dashed drafts. A post still waiting can be dragged to a new time; it
 * moves at once and Hoàn tác puts it back.
 */
export const PostCalendar: FC<Props> = ({ view, date, phone, onCompose }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const reduce = useReducedMotion();
  const now = useNow();
  const move = useMovePost();
  const shownView: CalendarView = phone ? "week" : view;
  const days = calendarDays(shownView, date);

  const {
    posts: all,
    isLoading,
    isError,
    error,
  } = useMarketingPostRange(workspaceSlug, rangeQuery(days));
  const { visible } = useUndoableDelete();
  const posts = visible(all);
  const byDay = useMemo(() => groupByDay(posts), [posts]);
  // Dịp sắp tới names on their days (the next 30 days only).
  const { occasions: upcoming } = useMarketingOccasions(workspaceSlug, !phone);
  const occasions = useMemo(() => {
    const names = new Map<string, string>();
    upcoming.forEach((o) => {
      const before = names.get(o.date);
      names.set(o.date, before ? `${before}, ${o.name}` : o.name);
    });
    return names;
  }, [upcoming]);

  // Posts fade up once, when the page first has them; not on refetch or ‹ ›.
  const entered = useRef(false);
  const enter = !entered.current && !isLoading ? enterOrder(byDay) : null;
  useEffect(() => {
    if (!isLoading) entered.current = true;
  }, [isLoading]);

  // The post just dropped settles from its lifted scale.
  const [settledId, setSettledId] = useState<string | null>(null);
  useEffect(() => {
    if (!settledId) return;
    const timer = setTimeout(() => setSettledId(null), 700);
    return () => clearTimeout(timer);
  }, [settledId]);

  // ‹ › slide the grid the way it went.
  const start = dayKey(days[0]);
  const previous = useRef(start);
  const direction = start >= previous.current ? 1 : -1;
  useEffect(() => {
    previous.current = start;
  }, [start]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
  );

  if (isError) throw error;

  const handleDragEnd = (event: DragEndEvent) => {
    // SAFETY: only CalendarPost registers draggables, always with DragData.
    const post = (event.active.data.current as DragData | undefined)?.post;
    const at = dropTime(event);
    if (!post?.scheduledAt || !at) return;
    if (at.getTime() === new Date(post.scheduledAt).getTime()) return;
    if (at.getTime() < Date.now() + MOVE_MARGIN_MS) {
      toast.error(t("marketing.posts.calendar.movePast"));
      return;
    }
    move(post, at);
    setSettledId(post.id);
  };

  if (phone) return <PhoneWeek days={days} byDay={byDay} now={now} />;

  const grid = { days, byDay, occasions, now, enter, settledId, onCompose };
  const offset = reduce ? 0 : STEP_SLIDE.x;

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="relative overflow-hidden">
        <AnimatePresence initial={false} mode="popLayout" custom={direction}>
          <motion.div
            key={`${shownView}-${start}`}
            custom={direction}
            variants={{
              enter: (dir: number) => ({ opacity: 0, x: dir * offset }),
              center: { opacity: 1, x: 0 },
              exit: (dir: number) => ({ opacity: 0, x: -dir * offset }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{
              duration: reduce ? REDUCED_FADE : STEP_SLIDE.duration,
              ease: EASE_OUT,
            }}
          >
            {shownView === "week" ? (
              <WeekGrid {...grid} />
            ) : (
              <MonthGrid {...grid} month={date} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <DragPreview size={shownView === "week" ? "regular" : "compact"} />
    </DndContext>
  );
};
