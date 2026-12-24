/**
 * First-run entrance shared by the onboarding welcome blocks and the agent
 * builder's current question: fade + 6px lift over 180ms ease-out. `starting:`
 * runs it without JS; reduced motion keeps the fade and drops the lift.
 *
 * Tailwind v4 compiles `translate-*` to the standalone `translate` property,
 * so the transition must list `translate`, not `transform`.
 */
export const ENTER_LIFT_180 =
  "transition-[opacity,translate] duration-[180ms] ease-out starting:opacity-0 starting:translate-y-1.5 motion-reduce:starting:translate-y-0";

/**
 * One block of a first-run screen. Give each block a `[transition-delay:Nms]`
 * (0, 60, 120 for header, body, actions); reduced motion drops the stagger.
 */
export const ENTER_BLOCK = `${ENTER_LIFT_180} motion-reduce:[transition-delay:0ms]`;

/** The `--ease-out` token as numbers, for motion transitions. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/** The `--ease-in-out` token as numbers, for motion transitions. */
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
