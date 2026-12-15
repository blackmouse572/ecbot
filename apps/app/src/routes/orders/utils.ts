import type { OrderGetResponseDto } from "@/hooks/api/orders";

/** "780.000 ₫" in Vietnamese, "₫780,000" in English. */
export const formatMoney = (amount: number, currency: string, locale: string) =>
  new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount);

/** "345.000" while typing an amount, grouped the way the language writes it. */
export const formatAmountInput = (amount: number | null, locale: string) =>
  amount === null ? "" : new Intl.NumberFormat(locale).format(amount);

/** Whole amounts only: "345.000", "345,000" and "345000đ" are all 345000. */
export const parseAmountInput = (text: string): number | null => {
  const digits = text.replace(/\D/g, "");

  return digits ? Number(digits) : null;
};

/** "Kem chống nắng × 2, Serum C × 1": an order's items on one line. */
export const itemsSummary = (order: Pick<OrderGetResponseDto, "items">) =>
  order.items.map((item) => `${item.name} × ${item.quantity}`).join(", ");
