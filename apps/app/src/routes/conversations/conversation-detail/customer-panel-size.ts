// The resizer (react-resizable-panels v2) sizes panels in percent of the
// split, so the customer column's 280px floor (its order card and two-column
// rows need it) is turned into a percent of the split's measured width.
export const CUSTOMER_PANEL_MIN_WIDTH_PX = 280;
export const CUSTOMER_PANEL_MAX_SIZE = 45;
const FLOOR_SIZE = 20;

export function customerPanelMinSize(splitWidth: number): number {
  if (splitWidth <= 0) return FLOOR_SIZE;
  const size = (CUSTOMER_PANEL_MIN_WIDTH_PX / splitWidth) * 100;
  return Math.min(CUSTOMER_PANEL_MAX_SIZE, Math.max(FLOOR_SIZE, size));
}
