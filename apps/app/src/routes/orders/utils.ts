import type { OrderGetResponseDto } from "@/hooks/api/orders";
import type { OrderFormData } from "./schemas";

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

/** The local calendar day an order was placed on, "2026-12-20". */
export const orderDay = (orderedAt: string) => {
  const date = new Date(orderedAt);

  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
};

/** How many orders and how much money a day holds, among the given orders. */
export const daySums = (
  orders: Pick<OrderGetResponseDto, "orderedAt" | "total">[],
  day: string,
) =>
  orders
    .filter((order) => orderDay(order.orderedAt) === day)
    .reduce(
      (sums, order) => ({
        count: sums.count + 1,
        total: sums.total + order.total,
      }),
      { count: 0, total: 0 },
    );

/** A bot order with an item the bot had no price for. */
export const lacksPrice = (order: Pick<OrderGetResponseDto, "items">) =>
  order.items.some((item) => item.unitPrice == null);

export const emptyOrderItem = (): OrderFormData["items"][number] => ({
  name: "",
  group: null,
  quantity: 1,
  unitPrice: null,
});

/** The items' sum, the total an order has unless the shop typed another. */
export const itemsTotal = (items: OrderFormData["items"]) =>
  items.reduce((sum, item) => sum + (item.unitPrice ?? 0) * item.quantity, 0);

const pad = (value: number) => String(value).padStart(2, "0");

/** "14:05", what a time input holds. */
export const timeOf = (date: Date) =>
  `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** The picked day, keeping the time already set. */
export const withDay = (current: Date, day: Date) => {
  const next = new Date(day);
  next.setHours(current.getHours(), current.getMinutes(), 0, 0);

  return next;
};

/** The same day at "HH:mm". */
export const withTime = (current: Date, time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  const next = new Date(current);
  next.setHours(hours, minutes, 0, 0);

  return next;
};
