import type { CustomerFactGetResponseDto } from "@/hooks/api/customer-facts";

export type FactKind = CustomerFactGetResponseDto["kind"];

// Allergies first: the one the shop must never miss.
export const FACT_KINDS = [
  "ALLERGY_DIET",
  "PREFERENCE",
  "COMPANION",
  "CONTACT",
  "OTHER",
] as const satisfies readonly FactKind[];

export const FACT_KIND_COLOR: Record<
  FactKind,
  "red" | "blue" | "purple" | "grey"
> = {
  ALLERGY_DIET: "red",
  PREFERENCE: "blue",
  COMPANION: "purple",
  CONTACT: "grey",
  OTHER: "grey",
};

// Same as the API and the bot.
export const FACT_MAX = 10;
export const FACT_TEXT_MAX = 200;

// After this the bot asks the customer again before relying on a fact.
export const FACT_STALE_DAYS = 183;
