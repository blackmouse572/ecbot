import { describe, expect, it } from "vitest";
import {
  CUSTOMER_PANEL_MAX_SIZE,
  customerPanelMinSize,
} from "./customer-panel-size";

describe("customerPanelMinSize", () => {
  it.each([800, 1000, 1400])(
    "keeps the customer column at 280px or wider in a %ipx split",
    (width) => {
      expect((customerPanelMinSize(width) / 100) * width).toBeCloseTo(280);
    },
  );

  it("never goes below 20% on a wide split", () => {
    expect(customerPanelMinSize(2400)).toBe(20);
  });

  it("never goes past the column's maximum on a narrow split", () => {
    expect(customerPanelMinSize(500)).toBe(CUSTOMER_PANEL_MAX_SIZE);
  });

  it("falls back to 20% before the split is measured", () => {
    expect(customerPanelMinSize(0)).toBe(20);
  });
});
