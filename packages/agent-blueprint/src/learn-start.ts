import { describeStart, type DescribeStart } from "./describe-start";
import {
  readSuggestAnswers,
  textFact,
  type AgentSuggestion,
  type SystemOneAnswer,
  type TextId,
} from "./suggest";

/** Where a learned detail came from: the channel's profile or a shop reply. */
export type LearnSource = { source: "page" | "chat"; quote: string };

export type LearnFact = LearnSource & {
  value: string;
  accountId: string;
  escalated: boolean;
};

/** A finished learn run's draft, as the API returns it. */
export type LearnDraft = {
  answers: Record<string, SystemOneAnswer>;
  facts: Partial<Record<string, LearnFact>>;
  greeting: string;
  escalated: string[];
};

export type LearnStart = DescribeStart & {
  /** Question id -> the line it was read from, for the source tag. */
  sources: Record<string, LearnSource>;
};

const isText = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0;

/** The profile a learn run starts the builder with, and what it answered. */
export function learnStart(
  draft: LearnDraft | null | undefined,
  language: string,
): LearnStart {
  const facts = draft?.facts ?? {};
  const texts: Partial<Record<TextId, string>> = {};
  for (const [id, f] of Object.entries(facts))
    if (f && isText(f.value)) texts[id as TextId] = f.value;
  const suggestion: AgentSuggestion = readSuggestAnswers(draft?.answers, texts);
  const start = describeStart(suggestion, "", language);
  const profile = isText(draft?.greeting)
    ? { ...start.profile, greeting: draft.greeting.trim() }
    : start.profile;
  const answered = isText(draft?.greeting)
    ? [...start.answered, "greeting"]
    : start.answered;

  const sources: Record<string, LearnSource> = {};
  for (const [id, f] of Object.entries(facts)) {
    if (!f || !isText(f.quote)) continue;
    const from = { source: f.source, quote: f.quote };
    if (id === "business_name") {
      if (profile.businessName) sources.businessName = from;
      continue;
    }
    const fact = textFact(profile.businessType, id as TextId);
    if (fact && profile.facts[fact]) sources[`facts.${fact}`] = from;
  }
  return { ...start, profile, answered, sources };
}
