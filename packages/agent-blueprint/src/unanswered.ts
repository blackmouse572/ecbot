import type { AgentProfile } from "./profile";
import {
  buildQuestionGroups,
  newAgentQuestionGroups,
  type QuestionOptions,
} from "./questions";

/** Questions the builder asks a new agent (the free-text hours fact, for
 * one, is asked through the hours picker instead). */
export function askedQuestions(
  profile: AgentProfile,
  options: QuestionOptions = {},
): Set<string> {
  return new Set(
    newAgentQuestionGroups(profile, options).flatMap((g) =>
      g.questions.map((q) => q.id),
    ),
  );
}

/** Questions a new agent is asked that the owner hasn't answered, in
 * catalog order. An agent saved before answers were tracked has none. */
export function unansweredQuestions(
  profile: AgentProfile,
  options: QuestionOptions = {},
): string[] {
  if (!profile.answered) return [];
  const answered = new Set(profile.answered);
  const asked = askedQuestions(profile, options);
  return buildQuestionGroups(profile, options)
    .flatMap((g) => g.questions.map((q) => q.id))
    .filter((id) => asked.has(id) && !answered.has(id));
}
