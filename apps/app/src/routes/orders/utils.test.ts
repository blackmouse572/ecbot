import { describe, expect, it } from "vitest";
import {
  formatAmountInput,
  formatMoney,
  itemsSummary,
  itemsTotal,
  parseAmountInput,
  timeOf,
  withDay,
  withTime,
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

describe("order form utils", () => {
  it("adds up the items, a missing price as nothing", () => {
    expect(
      itemsTotal([
        { name: "Serum", group: null, quantity: 2, unitPrice: 150_000 },
        { name: "Tư vấn", group: null, quantity: 1, unitPrice: null },
      ]),
    ).toBe(300_000);
  });

  it("changes the day or the time without touching the other", () => {
    const at = new Date(2026, 11, 20, 14, 5);

    expect(timeOf(at)).toBe("14:05");
    expect(withTime(at, "09:30")).toEqual(new Date(2026, 11, 20, 9, 30));
    expect(withDay(at, new Date(2026, 11, 1))).toEqual(
      new Date(2026, 11, 1, 14, 5),
    );
  });
});
