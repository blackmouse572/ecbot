import type { CustomerMergeSuggestionStatus } from "@/hooks/api/customer-merge-suggestions";

export const SUGGESTION_STATUSES: CustomerMergeSuggestionStatus[] = [
  "PENDING",
  "MERGED",
  "DISMISSED",
];

export const SUGGESTION_PAGE_SIZE = 50;

/** Fields the operator picks one side of when the two profiles differ. */
export const CHOICE_FIELDS = [
  "name",
  "phone",
  "email",
  "language",
  "profileSummary",
] as const;
