import type {
  CustomerMergeSuggestionConfirmRequestDto,
  CustomerMergeSuggestionCustomerSummaryDto,
  CustomerMergeSuggestionGetResponseDto,
} from "@/hooks/api/customer-merge-suggestions";
import { CHOICE_FIELDS } from "./constants";
import type { ChoiceField, MergeSide } from "./types";

type Summary = CustomerMergeSuggestionCustomerSummaryDto;
type ValueField = ChoiceField | "notes" | "profileSummary";

const valueOf = (customer: Summary, field: ValueField) =>
  customer[field]?.trim() || null;

/** The side the merge keeps: the API's pick, else A. */
export const survivorSideOf = (
  suggestion: CustomerMergeSuggestionGetResponseDto,
): MergeSide =>
  suggestion.suggestedSurvivorId === suggestion.customerB.id ? "B" : "A";

export const customerOfSide = (
  suggestion: CustomerMergeSuggestionGetResponseDto,
  side: MergeSide,
) => (side === "A" ? suggestion.customerA : suggestion.customerB);

/** Fields both profiles fill in with different values: the only questions. */
export const differingFields = (
  suggestion: CustomerMergeSuggestionGetResponseDto,
): ChoiceField[] =>
  CHOICE_FIELDS.filter((field) => {
    const a = valueOf(suggestion.customerA, field);
    const b = valueOf(suggestion.customerB, field);

    return !!a && !!b && a !== b;
  });

/** Where a field the operator is not asked about comes from. */
export const sideWithValue = (
  suggestion: CustomerMergeSuggestionGetResponseDto,
  field: ValueField,
  survivorSide: MergeSide,
): MergeSide | null => {
  const a = valueOf(suggestion.customerA, field);
  const b = valueOf(suggestion.customerB, field);

  if (a && b) return survivorSide;

  return a ? "A" : b ? "B" : null;
};

/** Notes keep both sides when they differ. */
export const notesOf = (suggestion: CustomerMergeSuggestionGetResponseDto) => {
  const a = valueOf(suggestion.customerA, "notes");
  const b = valueOf(suggestion.customerB, "notes");

  return [
    ...(a ? [{ side: "A" as const, value: a }] : []),
    ...(b && b !== a ? [{ side: "B" as const, value: b }] : []),
  ];
};

/** The confirm body: picks for asked fields, the filled side for the rest. */
export const buildConfirmRequest = (
  suggestion: CustomerMergeSuggestionGetResponseDto,
  picks: Partial<Record<ChoiceField, MergeSide>>,
): CustomerMergeSuggestionConfirmRequestDto => {
  const survivorSide = survivorSideOf(suggestion);
  const fieldResolutions: CustomerMergeSuggestionConfirmRequestDto["fieldResolutions"] =
    {};

  for (const field of [...CHOICE_FIELDS, "profileSummary"] as const) {
    const side =
      (field !== "profileSummary" && picks[field]) ||
      sideWithValue(suggestion, field, survivorSide);

    if (side) fieldResolutions[field] = side;
  }

  const notes = notesOf(suggestion);
  if (notes.length) {
    fieldResolutions.notes = notes.length === 2 ? "BOTH" : notes[0].side;
  }

  return {
    survivorId: customerOfSide(suggestion, survivorSide).id,
    fieldResolutions,
  };
};

const PAUSED_PERMISSIONS = new Set(["STOPPED", "PAUSED"]);

/** What the merged profile adds up to. An opt-out on either side wins. */
export const mergedTotals = (
  suggestion: CustomerMergeSuggestionGetResponseDto,
) => {
  const sides = [suggestion.customerA, suggestion.customerB];

  return {
    conversations: sides.reduce((n, c) => n + (c.conversationCount ?? 0), 0),
    channels: [...new Set(sides.flatMap((c) => c.channels ?? []))],
    orders: sides.reduce((n, c) => n + (c.orderCount ?? 0), 0),
    orderTotal: sides.reduce((n, c) => n + (c.orderTotal ?? 0), 0),
    tagIds: [...new Set(sides.flatMap((c) => c.tagIds ?? []))],
    optedOutBy: sides.find((c) =>
      PAUSED_PERMISSIONS.has(c.marketing?.permission ?? ""),
    ),
  };
};
