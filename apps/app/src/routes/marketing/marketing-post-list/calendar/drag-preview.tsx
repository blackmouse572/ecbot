import { useDate } from "@/hooks/use-date";
import { DragOverlay, useDndMonitor } from "@dnd-kit/core";
import { useRef, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { CalendarPostCard, type CalendarPostSize } from "./calendar-post-card";
import { dropTime, type DragData } from "./utils";

type Props = { size: CalendarPostSize };

/**
 * The lifted card under the pointer, and above it the time it would get
 * ("Dời sang Th 6 18/12, 19:00"). It keeps its own state so the grid does
 * not redraw on every pointer move.
 */
export const DragPreview: FC<Props> = ({ size }) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const [post, setPost] = useState<DragData["post"] | null>(null);
  const [at, setAt] = useState<Date | null>(null);
  const last = useRef<number | null>(null);

  const reset = () => {
    setPost(null);
    setAt(null);
    last.current = null;
  };

  useDndMonitor({
    // SAFETY: only CalendarPost registers draggables, always with DragData.
    onDragStart: (event) =>
      setPost(
        (event.active.data.current as DragData | undefined)?.post ?? null,
      ),
    onDragMove: (event) => {
      const next = dropTime(event);
      const time = next?.getTime() ?? null;
      if (time === last.current) return;
      last.current = time;
      setAt(next);
    },
    onDragEnd: reset,
    onDragCancel: reset,
  });

  return (
    <DragOverlay dropAnimation={null}>
      {post && (
        <div className="relative h-full cursor-grabbing">
          {at && (
            <span className="txt-compact-xsmall-plus bg-ui-bg-base shadow-elevation-tooltip text-ui-fg-base absolute -top-7 left-0 rounded-md px-2 py-1 whitespace-nowrap tabular-nums">
              {t("marketing.posts.calendar.moveTo", {
                time: formatDate(at, "EEE d/M, HH:mm"),
              })}
            </span>
          )}
          <CalendarPostCard post={post} size={size} lifted />
        </div>
      )}
    </DragOverlay>
  );
};
