/** Tuần: one row per hour, this tall in px. */
export const HOUR_HEIGHT = 56;

/** Tuần opens scrolled to the shop's morning. */
export const FIRST_SHOWN_HOUR = 7;

/** Tháng: a day shows this many posts, then "+N bài nữa". */
export const MONTH_DAY_POSTS = 3;

/** A card shows this many channel logos, then "+N". */
export const CARD_LOGOS = 3;

/** Sắp đăng: the next posts going out. */
export const UPCOMING_POSTS = 4;

/** Tuần drops land on quarter hours. */
export const SNAP_MINUTES = 15;

/** A post moved closer to now than this could go out before the save. */
export const MOVE_MARGIN_MS = 60_000;

/** Hoàn tác stays on screen this long after a move. */
export const UNDO_MS = 8_000;

/** Motion (Doop § 08 L5). Seconds, for motion/react. */
export const POST_ENTER = {
  duration: 0.24,
  stagger: 0.02,
  maxStagger: 10,
  y: 4,
};
export const STEP_SLIDE = { duration: 0.26, x: 24 };
export const DROP_SPRING = {
  type: "spring",
  duration: 0.5,
  bounce: 0.2,
} as const;
export const REDUCED_FADE = 0.12;

/** Below this width Bài đăng shows the day strip and bottom sheets. */
export const PHONE_QUERY = "(max-width: 767px)";

/** A time already gone: faint diagonal lines, nothing can be put there. */
export const PAST_HATCH =
  "bg-[repeating-linear-gradient(135deg,var(--border-base)_0_1px,transparent_1px_8px)]";

/** A slot or day a post is dragged over: an inset ring, never clipped. */
export const DROP_TARGET =
  "bg-ui-bg-highlight ring-1 ring-inset ring-ui-border-interactive";
