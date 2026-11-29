import { ArrowUturnLeft } from "@medusajs/icons";
import { clx } from "@medusajs/ui";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
} from "motion/react";
import { useRef, type FC, type ReactNode } from "react";
import { passedReplyThreshold, REPLY_SWIPE_PX } from "./swipe-reply-threshold";

const SPRING = { type: "spring", duration: 0.5, bounce: 0.2 } as const;

interface Props {
  /** Customer bubbles (start) swipe right, ours (end) swipe left. */
  align: "start" | "end";
  onReply: () => void;
  children: ReactNode;
}

/** Drag a bubble sideways on a touch screen to reply to it, like Messenger.
 *  Up and down stays the list's scroll. */
export const SwipeToReply: FC<Props> = ({ align, onReply, children }) => {
  const x = useMotionValue(0);
  const passed = useRef(false);
  const sign = align === "start" ? 1 : -1;
  const arrowOpacity = useTransform(x, [0, sign * REPLY_SWIPE_PX], [0, 1]);
  const arrowScale = useTransform(x, [0, sign * REPLY_SWIPE_PX], [0.6, 1]);

  // One light tick as the drag crosses the line, where the phone allows it.
  useMotionValueEvent(x, "change", (value) => {
    const now = passedReplyThreshold(value, align);
    if (now && !passed.current) navigator.vibrate?.(10);
    passed.current = now;
  });

  return (
    <div className="relative w-full">
      <motion.span
        aria-hidden
        style={{ opacity: arrowOpacity, scale: arrowScale }}
        className={clx(
          "bg-ui-bg-component text-ui-fg-base absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full",
          align === "start" ? "left-1" : "right-1",
        )}
      >
        <ArrowUturnLeft />
      </motion.span>
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={
          align === "start" ? { left: 0, right: 0.6 } : { left: 0.6, right: 0 }
        }
        dragSnapToOrigin={false}
        style={{ x, touchAction: "pan-y" }}
        onDragEnd={() => {
          if (passedReplyThreshold(x.get(), align)) onReply();
          animate(x, 0, SPRING);
        }}
      >
        {children}
      </motion.div>
    </div>
  );
};
