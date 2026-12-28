/** How the shop records orders, as picked on sign-up's last screen. */
export const ORDER_MODES = ["self", "system"] as const;

export type OrderMode = (typeof ORDER_MODES)[number];

/** Query params this screen reads. */
export const ONBOARD_ORDERS_PARAMS = {
  workspace: "workspace",
  mode: "mode",
} as const;
