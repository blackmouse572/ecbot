import type { AgentLearnRunResponseDto } from "@repo/client";

type Step = NonNullable<AgentLearnRunResponseDto["step"]>;

/** The steps the owner sees; the careful second pass shows as checking. */
export const LEARN_ROWS = [
  "read",
  "choose",
  "extract",
  "check",
  "write",
] as const;

const ROW_OF: Record<Step, (typeof LEARN_ROWS)[number]> = {
  read: "read",
  choose: "choose",
  extract: "extract",
  check: "check",
  escalate: "check",
  write: "write",
};

/** Index of the row a run is on (0 before it reports a step). */
export const learnRowIndex = (step?: Step | null) =>
  step ? LEARN_ROWS.indexOf(ROW_OF[step]) : 0;

const OPENED_KEY = "ecbot.learnRunsOpened";

/** Finished runs the owner already opened as a draft (agent list hides them). */
export const openedLearnRuns = (): string[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(OPENED_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};

export const markLearnRunOpened = (id: string) => {
  try {
    const ids = [id, ...openedLearnRuns().filter((x) => x !== id)].slice(0, 20);
    localStorage.setItem(OPENED_KEY, JSON.stringify(ids));
  } catch {
    // Private mode: the card may show once more, nothing breaks.
  }
};
