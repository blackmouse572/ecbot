import type { CHOICE_FIELDS } from "./constants";

export type ChoiceField = (typeof CHOICE_FIELDS)[number];

export type MergeSide = "A" | "B";
