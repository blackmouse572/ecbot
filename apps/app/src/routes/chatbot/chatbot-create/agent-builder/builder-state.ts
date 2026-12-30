import {
  askedQuestions,
  buildQuestionGroups,
  createProfile,
  getBusinessType,
  newAgentQuestionGroups,
  prefillFromText,
  readAnswer,
  writeAnswer,
  type AgentProfile,
  type AgentSuggestion,
  type LearnSource,
  type BusinessTypeId,
  type Question,
  type QuestionGroup,
  type QuestionOptions,
} from "@repo/agent-blueprint";
import type { AccountGetDetailResponseDto } from "@repo/client";

/** Just enough of a linked account to derive the channels answer and the
 * answered summary without a query round trip. */
export type LinkedAccountRef = Pick<
  AccountGetDetailResponseDto,
  "id" | "type" | "name"
>;

export type BuilderState = {
  profile: AgentProfile | null;
  suggestion: AgentSuggestion | null;
  /** The description named the business type (by suggestion or keywords). */
  understood: boolean;
  source: "describe" | "template" | "learn" | "hydrate" | null;
  /** Learned answers by question id: the line each was read from. */
  learnSources: Record<string, LearnSource>;
  // The raw text typed into the step-0 describe box, kept only to redisplay
  // it as the step-0 answer bubble (it isn't part of AgentProfile).
  describeText: string | null;
  answered: string[];
  editing: string | null;
  chatbotId: string | null;
  finished: boolean;
  // The owner chose "later" when asked to activate after the channel step.
  activateLater: boolean;
  // How many suggested skills the owner added before the ask to activate
  // (0 = skipped, -1 = nothing to suggest), or null while not answered.
  recommended: number | null;
  // What the owner said the shop manages orders, stock or appointments
  // with ("" = nothing), or null while not answered. Picks the tools.
  uses: string | null;
  // The accounts currently linked to this draft, tracked locally (not just
  // ids) so both the channels answer and the answered summary can be
  // derived synchronously right after a link/unlink, without waiting on a
  // query refetch.
  linkedAccounts: LinkedAccountRef[];
  // Quản lý đơn hàng trong Ecbot: off leaves out who closes an order.
  ordersEnabled: boolean;
};

export type BuilderAction =
  | {
      type: "start";
      profile: AgentProfile;
      suggestion: AgentSuggestion | null;
      source: "describe" | "template" | "learn";
      /** Where each learned answer came from (source "learn"). */
      learnSources?: Record<string, LearnSource>;
      /** Question ids the description already answered (#256). */
      answered?: string[];
      understood?: boolean;
      description?: string;
      prefillBusinessName?: string;
    }
  | {
      type: "hydrate";
      profile: AgentProfile;
      chatbotId: string;
      finished: boolean;
      accounts?: LinkedAccountRef[];
    }
  | { type: "answer"; question: Question; value: unknown }
  | { type: "skip"; question: Question }
  | { type: "edit"; questionId: string }
  | { type: "restart" }
  | { type: "draftCreated"; chatbotId: string }
  | { type: "finished" }
  | { type: "activateLater" }
  | { type: "recommended"; added: number }
  | { type: "uses"; uses: string }
  | { type: "accountsLinked"; accounts: LinkedAccountRef[] }
  | { type: "accountsUnlinked"; ids: string[] }
  | { type: "ordersEnabled"; enabled: boolean };

export type Step = { group: QuestionGroup; question: Question };

export const initialBuilderState: BuilderState = {
  profile: null,
  suggestion: null,
  understood: false,
  source: null,
  learnSources: {},
  describeText: null,
  answered: [],
  editing: null,
  chatbotId: null,
  finished: false,
  activateLater: false,
  recommended: null,
  uses: null,
  linkedAccounts: [],
  ordersEnabled: true,
};

/** A new agent asks every question, with its channel turn last; reopening one uses the catalog order. */
export function questionGroups(
  profile: AgentProfile,
  catalogOrder = false,
  options: QuestionOptions = {},
): QuestionGroup[] {
  return catalogOrder
    ? buildQuestionGroups(profile, options)
    : newAgentQuestionGroups(profile, options);
}

export const usesCatalogOrder = (state: BuilderState) =>
  state.source === "hydrate";

export function steps(
  profile: AgentProfile,
  catalogOrder = false,
  options: QuestionOptions = {},
): Step[] {
  return questionGroups(profile, catalogOrder, options).flatMap((group) =>
    group.questions.map((question) => ({ group, question })),
  );
}

// #151: most answers are a tap or a short phrase, and several can be skipped.
const SECONDS_PER_QUESTION = 15;

/** Rough minutes left from this question to the end, never below one. */
export function minutesLeft({
  current,
  total,
}: {
  current: number;
  total: number;
}): number {
  return Math.max(
    1,
    Math.ceil(((total - current + 1) * SECONDS_PER_QUESTION) / 60),
  );
}

export function currentStep(state: BuilderState): Step | null {
  if (!state.profile) return null;
  const all = steps(state.profile, usesCatalogOrder(state), state);
  if (state.editing)
    return all.find((s) => s.question.id === state.editing) ?? null;
  return all.find((s) => !state.answered.includes(s.question.id)) ?? null;
}

// Owner decision (batch 3): the draft is created once agentName is
// answered, the 3rd identity question for every business type, so this
// holds regardless of type, not right after businessType.
export function isDraftReady(state: BuilderState): boolean {
  return !!state.profile && state.answered.includes("agentName");
}

/** The question after which the builder asks whether to activate: the last
 * one a new agent is asked. */
export function activationAnchor(
  profile: AgentProfile,
  options: QuestionOptions = {},
): string {
  return steps(profile, false, options).at(-1)!.question.id;
}

/** Whether the ask to activate shows in the thread. Not for a reopened
 * agent, which already went through the builder once. */
export function asksActivation(state: BuilderState): boolean {
  if (!state.profile || !state.chatbotId || state.source === "hydrate")
    return false;
  // Every question answered, since a description can answer the last one first (#256).
  return (
    steps(state.profile, false, state).every((s) =>
      state.answered.includes(s.question.id),
    ) && state.editing !== activationAnchor(state.profile, state)
  );
}

/** The skill and tool suggestions show, before the ask to activate, and
 * are not answered yet. */
export function awaitsRecommendations(state: BuilderState): boolean {
  return asksActivation(state) && state.recommended === null && !state.finished;
}

/** What the shop already uses is asked, before the suggestions, and not
 * answered yet. */
export function awaitsUses(state: BuilderState): boolean {
  return asksActivation(state) && state.uses === null && !state.finished;
}

/** The ask is shown and not answered yet: the next question waits. */
export function awaitsActivation(state: BuilderState): boolean {
  return asksActivation(state) && !state.finished && !state.activateLater;
}

/** A reopened agent's answered questions. Agents made before answers were
 * saved count as fully answered; questions a new agent isn't asked (the
 * free-text hours) count as answered, so resuming asks what's left. */
export function hydratedAnswers(
  profile: AgentProfile,
  options: QuestionOptions,
): string[] {
  const all = steps(profile, true, options).map((s) => s.question.id);
  if (!profile.answered) return all;
  const asked = askedQuestions(profile, options);
  return [
    ...profile.answered,
    ...all.filter((id) => !asked.has(id) && !profile.answered!.includes(id)),
  ];
}

/** The profile autosave sends: what the owner answered rides along, so the
 * agent page can say how many questions are left. */
export function savedProfile(state: BuilderState): AgentProfile | null {
  return state.profile && { ...state.profile, answered: state.answered };
}

export function isComplete(state: BuilderState): boolean {
  return !!state.profile && currentStep({ ...state, editing: null }) === null;
}

const KEEP_PRESET_ON_SKIP = new Set<string>([
  // An agent with no goal has nothing to do, so a skip keeps the type's.
  "goals",
  "rules",
  "collect",
  "handoffWhen",
]);

// The new type re-seeds these from its preset, so their old answers no longer
// apply. Everything else the owner answered is theirs, not the type's.
const RESET_ON_TYPE_CHANGE = [
  "goals",
  "rules",
  "collect",
  "handoffWhen",
  "placedOrders",
  "unsure",
  "followUpQuestions",
  "afterHours",
] as const;

const addOnce = (list: string[], id: string) =>
  list.includes(id) ? list : [...list, id];

const withoutKey = <T>(record: Record<string, T>, key: string) => {
  if (!(key in record)) return record;
  const { [key]: _dropped, ...rest } = record;
  return rest;
};

export function builderReducer(
  state: BuilderState,
  action: BuilderAction,
): BuilderState {
  switch (action.type) {
    case "start": {
      // Answers already given in the description (the business name, a
      // return policy) are filled in, not asked again (#150, #156).
      const profile =
        action.source === "describe" && action.description
          ? prefillFromText(action.profile, action.description)
          : action.profile;
      // The channel the owner came from names the business unless an answer
      // (a description) already provided one; remains unanswered, so the
      // question still asks, prefilled.
      const seeded =
        action.prefillBusinessName && !profile.businessName.trim()
          ? { ...profile, businessName: action.prefillBusinessName }
          : profile;
      return {
        ...initialBuilderState,
        ordersEnabled: state.ordersEnabled,
        // Preserve an existing draft's id (and its linked accounts):
        // choosing a template (or a new description) after `restart`
        // updates that draft instead of creating a second one.
        chatbotId: state.chatbotId,
        linkedAccounts: state.linkedAccounts,
        profile: seeded,
        suggestion: action.suggestion,
        understood: action.understood ?? false,
        source: action.source,
        learnSources: action.learnSources ?? {},
        describeText:
          action.source === "template" ? null : (action.description ?? null),
        // The template already chose the business type.
        answered:
          action.source === "template"
            ? ["businessType"]
            : (action.answered ?? []),
      };
    }
    case "hydrate":
      return {
        ...initialBuilderState,
        ordersEnabled: state.ordersEnabled,
        profile: action.profile,
        source: "hydrate",
        chatbotId: action.chatbotId,
        finished: action.finished,
        answered: hydratedAnswers(action.profile, state),
        linkedAccounts: action.accounts ?? [],
      };
    case "answer": {
      if (!state.profile) return state;
      const typeChanged =
        action.question.id === "businessType" &&
        action.value !== state.profile.businessType;
      const written = writeAnswer(
        state.profile,
        action.question.path,
        action.value,
      );
      // "What makes you different" often states a policy asked later (#156).
      const profile =
        action.question.id === "difference" && typeof action.value === "string"
          ? prefillFromText(written, action.value)
          : written;
      let answered = addOnce(state.answered, action.question.id);
      if (typeChanged) {
        // Keep the answers that do not depend on the type, so editing the
        // type does not walk the owner through the whole form again. Only the
        // preset-driven questions are asked anew.
        const wasPersonal = getBusinessType(
          state.profile.businessType,
        ).personal;
        const isPersonal = getBusinessType(
          action.value as BusinessTypeId,
        ).personal;
        const reset = new Set<string>(RESET_ON_TYPE_CHANGE);
        if (wasPersonal !== isPersonal) {
          // The same question means a business name or the owner's name, and
          // these only exist for one side of that switch.
          reset.add("businessName");
          reset.add("channels");
          reset.add("openingHours");
        }
        answered = addOnce(
          state.answered.filter((id) => !reset.has(id)),
          "businessType",
        );
      }
      // A changed answer is the owner's own now: its source tag goes. A new
      // type re-asks the facts, so every learned tag goes.
      const changed =
        JSON.stringify(readAnswer(state.profile, action.question.path)) !==
        JSON.stringify(action.value);
      const learnSources = typeChanged
        ? {}
        : changed
          ? withoutKey(state.learnSources, action.question.id)
          : state.learnSources;
      return { ...state, profile, answered, learnSources, editing: null };
    }
    case "skip": {
      if (!state.profile) return state;
      // Skip means "no answer of my own": drop what auto-fill added. Safety
      // rules, contact fields and handoff triggers fall back to the preset,
      // other choices and text are cleared, and a yes/no keeps its default.
      const { kind, path, required } = action.question;
      const preset = createProfile(
        state.profile.businessType,
        state.profile.primaryLanguage,
      );
      const skipped = KEEP_PRESET_ON_SKIP.has(path.field)
        ? readAnswer(preset, path)
        : kind === "multi"
          ? []
          : kind === "text"
            ? ""
            : undefined;
      const profile =
        required || skipped === undefined
          ? state.profile
          : writeAnswer(state.profile, path, skipped);
      return {
        ...state,
        profile,
        answered: addOnce(state.answered, action.question.id),
        learnSources: withoutKey(state.learnSources, action.question.id),
        editing: null,
      };
    }
    case "edit":
      return { ...state, editing: action.questionId };
    case "restart":
      // Back to step 0. Keeps chatbotId (and its linked accounts) so
      // choosing again updates the existing draft instead of creating a
      // second one.
      return {
        ...initialBuilderState,
        ordersEnabled: state.ordersEnabled,
        chatbotId: state.chatbotId,
        linkedAccounts: state.linkedAccounts,
      };
    case "draftCreated":
      return { ...state, chatbotId: action.chatbotId };
    case "finished":
      return { ...state, finished: true };
    case "activateLater":
      return { ...state, activateLater: true };
    case "recommended":
      return { ...state, recommended: action.added };
    case "uses":
      return { ...state, uses: action.uses };
    case "accountsLinked": {
      const existingIds = new Set(state.linkedAccounts.map((a) => a.id));
      const additions = action.accounts.filter((a) => !existingIds.has(a.id));
      return {
        ...state,
        linkedAccounts: [...state.linkedAccounts, ...additions],
      };
    }
    case "ordersEnabled":
      return { ...state, ordersEnabled: action.enabled };
    case "accountsUnlinked":
      return {
        ...state,
        linkedAccounts: state.linkedAccounts.filter(
          (a) => !action.ids.includes(a.id),
        ),
      };
  }
}
