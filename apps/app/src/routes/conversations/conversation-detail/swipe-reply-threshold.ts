/** How far a bubble travels before letting go replies to it. */
export const REPLY_SWIPE_PX = 56;

/** Whether a drag of `offset` px has gone far enough, in the bubble's own
 *  direction (customer bubbles right, ours left). */
export const passedReplyThreshold = (
  offset: number,
  align: "start" | "end",
): boolean =>
  align === "start" ? offset >= REPLY_SWIPE_PX : offset <= -REPLY_SWIPE_PX;
