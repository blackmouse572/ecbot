import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { EASE_OUT } from "@/libs/motion";
import { clx } from "@medusajs/ui";
import { useDraggable } from "@dnd-kit/core";
import { motion, useReducedMotion } from "motion/react";
import type { FC } from "react";
import { DROP_SPRING, POST_ENTER, REDUCED_FADE } from "./constants";
import { CalendarPostCard, type CalendarPostSize } from "./calendar-post-card";
import { PostQuickLook } from "./post-quick-look";
import { canMove, postTitle } from "./utils";

type Props = {
  post: MarketingPostGetResponseDto;
  size: CalendarPostSize;
  /** Its place in the first-load stagger; left out once the page is up. */
  enterIndex?: number;
  /** Just dropped here: settle from the lifted scale. */
  settle?: boolean;
  /** Inside a "+N" list the post opens, but is not dragged from. */
  draggable?: boolean;
};

/**
 * A post on the grid: click for Xem nhanh, drag (when it is still waiting
 * for its time) to give it a new one.
 */
export const CalendarPost: FC<Props> = ({
  post,
  size,
  enterIndex,
  settle = false,
  draggable = true,
}) => {
  const reduce = useReducedMotion();
  const movable = draggable && canMove(post);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: post.id,
    data: { post },
    disabled: !movable,
  });

  const entering = enterIndex !== undefined;
  const initial = settle
    ? reduce
      ? { opacity: 0.6 }
      : { scale: 1.02 }
    : entering
      ? reduce
        ? { opacity: 0 }
        : { opacity: 0, y: POST_ENTER.y }
      : false;
  const transition = reduce
    ? { duration: REDUCED_FADE }
    : settle
      ? DROP_SPRING
      : {
          duration: POST_ENTER.duration,
          ease: EASE_OUT,
          delay:
            Math.min(enterIndex ?? 0, POST_ENTER.maxStagger) *
            POST_ENTER.stagger,
        };

  return (
    <motion.div
      initial={initial}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={transition}
      className={clx(
        "min-w-0",
        size === "regular" && "h-full",
        isDragging && "opacity-40",
      )}
    >
      <PostQuickLook post={post}>
        <button
          ref={setNodeRef}
          type="button"
          // A post that can't move is a plain button: no "draggable", and
          // no aria-disabled, since it still opens Xem nhanh.
          {...(movable ? { ...attributes, ...listeners } : {})}
          aria-label={postTitle(post.text)}
          className="block h-full w-full rounded-md outline-none focus-visible:shadow-borders-focus"
          data-testid="calendar-post"
        >
          <CalendarPostCard post={post} size={size} />
        </button>
      </PostQuickLook>
    </motion.div>
  );
};
