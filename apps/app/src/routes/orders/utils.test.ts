import { describe, expect, it } from "vitest";
import {
  formatAmountInput,
  formatMoney,
  itemsSummary,
  parseAmountInput,
} from "./utils";

describe("itemsSummary", () => {
  it("lists each item with its quantity", () => {
    expect(
      itemsSummary({
        items: [
          { id: "1", name: "Kem", quantity: 2 },
          { id: "2", name: "Serum C", quantity: 1 },
          // SAFETY: itemsSummary reads only the name and quantity.
        ] as never,
      }),
    ).toBe("Kem × 2, Serum C × 1");
  });
});

describe("order utils", () => {
  it("formats đồng the Vietnamese way", () => {
    // Intl puts a no-break space before the sign.
    expect(formatMoney(780000, "VND", "vi")).toMatch(/^780\.000\s₫$/);
    expect(formatAmountInput(345000, "vi")).toBe("345.000");
    expect(formatAmountInput(null, "vi")).toBe("");
  });

  it("reads an amount however it was typed", () => {
    expect(parseAmountInput("345.000")).toBe(345000);
    expect(parseAmountInput("1,500,000đ")).toBe(1500000);
    expect(parseAmountInput("")).toBeNull();
  });
});
