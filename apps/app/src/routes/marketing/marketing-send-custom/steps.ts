import type { MarketingStepRequestDto } from "@repo/client";
import {
  MARKETING_STEPS_MAX,
  MARKETING_WAIT_DEFAULT_HOURS,
  MARKETING_WAIT_MAX_HOURS,
} from "../constants";
import type { MarketingStepType } from "../types";

/** A step as the form holds it: `key` keeps its card while steps move. */
export type StepFormData = {
  key: string;
  type: MarketingStepType;
  hours?: number;
  message?: number;
  tagId?: string;
  yes?: StepFormData[];
  no?: StepFormData[];
};

/** What is wrong with the steps, as a `marketing.custom.flow.errors` key. */
export type StepsError = "noSend" | "tag" | "hours" | "max";

const key = () => crypto.randomUUID();

/** A new step of `type`, ready to fill in. */
export const newStep = (
  type: MarketingStepType,
  { message = 0 }: { message?: number } = {},
): StepFormData => {
  switch (type) {
    case "WAIT":
      return { key: key(), type, hours: MARKETING_WAIT_DEFAULT_HOURS };
    case "SEND":
      return { key: key(), type, message };
    case "IF_REPLIED":
      return { key: key(), type, yes: [], no: [] };
    default:
      return { key: key(), type };
  }
};

/** Every step, those inside Có and Chưa included. */
const flatten = (steps: StepFormData[]): StepFormData[] =>
  steps.flatMap((s) =>
    s.type === "IF_REPLIED" ? [s, ...(s.yes ?? []), ...(s.no ?? [])] : [s],
  );

export const stepCount = (steps: StepFormData[]) => flatten(steps).length;

export const stepsError = (steps: StepFormData[]): StepsError | null => {
  const all = flatten(steps);

  if (all.length > MARKETING_STEPS_MAX) return "max";

  if (!all.some((s) => s.type === "SEND")) return "noSend";

  if (all.some((s) => s.type === "TAG" && !s.tagId)) return "tag";

  const badHours = (s: StepFormData) =>
    s.type === "WAIT" &&
    !(
      Number.isInteger(s.hours) &&
      (s.hours ?? 0) >= 1 &&
      (s.hours ?? 0) <= MARKETING_WAIT_MAX_HOURS
    );

  return all.some(badHours) ? "hours" : null;
};

/** The steps as the API takes them, without the form's keys. */
export const toStepDtos = (steps: StepFormData[]): MarketingStepRequestDto[] =>
  steps.map(({ key: _key, yes, no, ...step }) =>
    step.type === "IF_REPLIED"
      ? { ...step, yes: toStepDtos(yes ?? []), no: toStepDtos(no ?? []) }
      : step,
  );

/** Only Tin 1, once: what a send does with no steps at all. */
export const isPlainSend = (steps: StepFormData[]) =>
  steps.length === 1 && steps[0].type === "SEND" && steps[0].message === 0;

/** A new Tin goes, a day later, to whoever has not replied yet. */
export const withMessageAdded = (
  steps: StepFormData[],
  message: number,
): StepFormData[] => [
  ...steps,
  newStep("WAIT"),
  { ...newStep("IF_REPLIED"), no: [newStep("SEND", { message })] },
];

/**
 * Drops the sends of a removed Tin; later Tin move down one. A branch left
 * with nothing in it goes with the Chờ before it, and so does a Chờ left at
 * the end.
 */
export const withMessageRemoved = (
  steps: StepFormData[],
  message: number,
): StepFormData[] => {
  const kept: StepFormData[] = [];

  for (const s of withoutSends(steps, message)) {
    if (s.type === "IF_REPLIED" && !s.yes?.length && !s.no?.length) {
      if (kept.at(-1)?.type === "WAIT") kept.pop();
      continue;
    }

    kept.push(s);
  }

  let end = kept.length;

  while (end > 0 && kept[end - 1].type === "WAIT") end -= 1;

  return kept.slice(0, end);
};

const withoutSends = (steps: StepFormData[], message: number): StepFormData[] =>
  steps.flatMap((s) => {
    if (s.type === "SEND" && s.message === message) return [];

    if (s.type === "SEND" && (s.message ?? 0) > message) {
      return [{ ...s, message: (s.message ?? 0) - 1 }];
    }

    if (s.type === "IF_REPLIED") {
      return [
        {
          ...s,
          yes: withoutSends(s.yes ?? [], message),
          no: withoutSends(s.no ?? [], message),
        },
      ];
    }

    return [s];
  });

const sendsIn = (steps: StepFormData[]) =>
  flatten(steps).some((s) => s.type === "SEND");

/**
 * For each Chờ with a send after it, the hours since the start by then.
 * Past a channel's free window, that send cannot reach the customer.
 */
export const waitHours = (steps: StepFormData[]) => {
  const totals = new Map<string, number>();

  const walk = (list: StepFormData[], start: number, after: boolean) => {
    let hours = start;

    list.forEach((s, i) => {
      const rest = list.slice(i + 1);

      if (s.type === "WAIT") {
        hours += s.hours ?? 0;

        if (sendsIn(rest) || after) totals.set(s.key, hours);
      }

      if (s.type === "IF_REPLIED") {
        const later = after || sendsIn(rest);
        walk(s.yes ?? [], hours, later);
        walk(s.no ?? [], hours, later);
      }
    });
  };

  walk(steps, 0, false);

  return totals;
};

/** Runs `edit` on each list of steps: the top one and every branch. */
const mapLists = (
  steps: StepFormData[],
  edit: (list: StepFormData[]) => StepFormData[],
): StepFormData[] =>
  edit(steps).map((s) =>
    s.type === "IF_REPLIED"
      ? { ...s, yes: edit(s.yes ?? []), no: edit(s.no ?? []) }
      : s,
  );

export const updateStep = (
  steps: StepFormData[],
  key: string,
  patch: Partial<StepFormData>,
) =>
  mapLists(steps, (list) =>
    list.map((s) => (s.key === key ? { ...s, ...patch } : s)),
  );

export const removeStep = (steps: StepFormData[], key: string) =>
  mapLists(steps, (list) => list.filter((s) => s.key !== key));

/** Where a new step goes: a branch of an IF_REPLIED, or the end. */
export type StepPlace = { key: string; side: "yes" | "no" };

export const withStep = (
  steps: StepFormData[],
  step: StepFormData,
  place?: StepPlace,
): StepFormData[] =>
  place
    ? steps.map((s) =>
        s.key === place.key
          ? { ...s, [place.side]: [...(s[place.side] ?? []), step] }
          : s,
      )
    : [...steps, step];

/** One place up (-1) or down (1) in the step's own list. */
export const moveStep = (
  steps: StepFormData[],
  key: string,
  by: -1 | 1,
): StepFormData[] => {
  const from = steps.findIndex((s) => s.key === key);
  const to = from + by;

  if (from === -1 || to < 0 || to >= steps.length) return steps;

  const next = [...steps];
  [next[from], next[to]] = [next[to], next[from]];

  return next;
};
