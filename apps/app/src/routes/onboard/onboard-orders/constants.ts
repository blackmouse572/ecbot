/** How the shop records orders, as picked on sign-up's second screen. */
export const ORDER_MODES = ["self", "system"] as const;

export type OrderMode = (typeof ORDER_MODES)[number];

/** Query params this screen owns; the rest go on to the agent builder. */
export const ONBOARD_ORDERS_PARAMS = {
  workspace: "workspace",
  mode: "mode",
} as const;
