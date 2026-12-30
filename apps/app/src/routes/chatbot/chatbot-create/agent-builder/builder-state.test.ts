import { createProfile } from "@repo/agent-blueprint";
import { describe, expect, it } from "vitest";
import {
  activationAnchor,
  asksActivation,
  awaitsRecommendations,
  awaitsUses,
  builderReducer,
  currentStep,
  initialBuilderState,
  isComplete,
  isDraftReady,
  savedProfile,
  steps,
  type BuilderState,
} from "./builder-state";

// Generic reducer-flow tests use "describe" so businessType starts
// unanswered; the template-specific skip behavior (section B) gets its own
// helper below.
const started = (): BuilderState =>
  builderReducer(initialBuilderState, {
    type: "start",
    profile: createProfile("beauty", "vi"),
    suggestion: null,
    source: "describe",
  });

// Reopening an agent shows every question, so the questions a new agent is
// not asked are reached through a reopened (hydrate) thread.
const reopened = (): BuilderState => ({ ...started(), source: "hydrate" });

const startedFromTemplate = (): BuilderState =>
  builderReducer(initialBuilderState, {
    type: "start",
    profile: createProfile("beauty", "vi"),
    suggestion: null,
    source: "template",
  });

function answerAllUntil(
  state: BuilderState,
  stop: (s: BuilderState) => boolean,
): BuilderState {
  let s = state;
  for (let guard = 0; guard < 100 && !stop(s); guard++) {
    const step = currentStep(s)!;
    s = builderReducer(s, { type: "skip", question: step.question });
  }
  return s;
}

describe("builderReducer", () => {
  it("starts on the first identity question", () => {
    expect(currentStep(started())?.question.id).toBe("businessType");
  });

  it("skips the business-type question when starting from a template", () => {
    const s = startedFromTemplate();
    expect(s.answered).toEqual(["businessType"]);
    expect(currentStep(s)?.question.id).toBe("businessName");
  });

  it("seeds an empty business name from the channel the owner came from", () => {
    const s = builderReducer(initialBuilderState, {
      type: "start",
      profile: createProfile("beauty", "en"),
      suggestion: null,
      source: "template",
      prefillBusinessName: "Axios English Center",
    });
    expect(s.profile!.businessName).toBe("Axios English Center");
  });

  it("never overwrites a business name already provided", () => {
    const profile = {
      ...createProfile("beauty", "en"),
      businessName: "Lotus Spa",
    };
    const s = builderReducer(initialBuilderState, {
      type: "start",
      profile,
      suggestion: null,
      source: "template",
      prefillBusinessName: "Axios English Center",
    });
    expect(s.profile!.businessName).toBe("Lotus Spa");
  });

  // Skipping must not drop the preset's safety rules, contact fields or
  // handoff triggers; it only drops what auto-fill added on top of them.
  it.each(["rules", "collect", "handoffWhen"] as const)(
    "resets %s to the preset when skipped",
    (id) => {
      const s0 = answerAllUntil(
        reopened(),
        (x) => currentStep(x)?.question.id === id,
      );
      const preset = createProfile("beauty", "vi")[id];
      expect(preset.length).toBeGreaterThan(0);
      const filled = { ...s0, profile: { ...s0.profile!, [id]: [] } };
      const s1 = builderReducer(filled, {
        type: "skip",
        question: currentStep(filled)!.question,
      });
      expect(s1.profile![id]).toEqual(preset);
      expect(s1.answered).toContain(id);
    },
  );

  it("drops rules auto-fill added when the rules question is skipped", () => {
    const s0 = answerAllUntil(
      reopened(),
      (x) => currentStep(x)?.question.id === "rules",
    );
    const filled = {
      ...s0,
      profile: {
        ...s0.profile!,
        rules: [...s0.profile!.rules, "no_competitors" as const],
      },
    };
    const s1 = builderReducer(filled, {
      type: "skip",
      question: currentStep(filled)!.question,
    });
    expect(s1.profile!.rules).toEqual(createProfile("beauty", "vi").rules);
    expect(s1.profile!.rules).toContain("no_medical_advice");
  });

  it("clears other optional choices when skipped", () => {
    const s0 = answerAllUntil(
      reopened(),
      (x) => currentStep(x)?.question.id === "personality",
    );
    const s1 = builderReducer(s0, {
      type: "skip",
      question: currentStep(s0)!.question,
    });
    expect(s1.profile!.personality).toEqual([]);
  });

  it("clears an auto-filled text answer when it is skipped", () => {
    const s0 = answerAllUntil(
      started(),
      (x) => currentStep(x)?.question.id === "difference",
    );
    const filled = {
      ...s0,
      profile: { ...s0.profile!, difference: "Auto-filled" },
    };
    const s1 = builderReducer(filled, {
      type: "skip",
      question: currentStep(filled)!.question,
    });
    expect(s1.profile!.difference).toBe("");
  });

  it("records an answer and moves to the next question", () => {
    const s0 = started();
    const s1 = builderReducer(s0, {
      type: "answer",
      question: currentStep(s0)!.question,
      value: "beauty",
    });
    expect(s1.answered).toEqual(["businessType"]);
    expect(currentStep(s1)?.question.id).toBe("businessName");
  });

  it("re-opens an answered question for editing, then resumes", () => {
    const s1 = builderReducer(started(), {
      type: "skip",
      question: currentStep(started())!.question,
    });
    const editing = builderReducer(s1, {
      type: "edit",
      questionId: "businessType",
    });
    expect(currentStep(editing)?.question.id).toBe("businessType");
    const back = builderReducer(editing, {
      type: "answer",
      question: currentStep(editing)!.question,
      value: "beauty",
    });
    expect(back.editing).toBeNull();
    expect(currentStep(back)?.question.id).toBe("businessName");
  });

  it("keeps answers that do not depend on the type when it changes", () => {
    const s = answerAllUntil(started(), (x) =>
      x.answered.includes("difference"),
    );
    const edited = builderReducer(
      builderReducer(s, { type: "edit", questionId: "businessType" }),
      {
        type: "answer",
        question: steps(s.profile!)[0].question,
        value: "restaurant",
      },
    );
    // The preset-driven answers are asked again; the owner's own answers stay.
    expect(edited.profile!.goals).toContain("reservations");
    expect(edited.answered).not.toContain("goals");
    expect(edited.answered).toEqual(
      expect.arrayContaining(["businessName", "agentName", "difference"]),
    );
    expect(currentStep(edited)?.question.id).toBe("goals");
  });

  it("asks for the name again when the type switches between business and personal", () => {
    const s = answerAllUntil(started(), (x) =>
      x.answered.includes("difference"),
    );
    const edited = builderReducer(
      builderReducer(s, { type: "edit", questionId: "businessType" }),
      {
        type: "answer",
        question: steps(s.profile!)[0].question,
        value: "personal_email",
      },
    );
    expect(edited.answered).not.toContain("businessName");
    expect(currentStep(edited)?.question.id).toBe("businessName");
  });

  it("is draft-ready only once agentName is answered (owner decision: step 3, not businessType)", () => {
    let s = started();
    expect(isDraftReady(s)).toBe(false);
    s = builderReducer(s, {
      type: "answer",
      question: currentStep(s)!.question,
      value: "beauty",
    }); // businessType
    expect(isDraftReady(s)).toBe(false);
    expect(currentStep(s)?.question.id).toBe("businessName");
    s = builderReducer(s, {
      type: "answer",
      question: currentStep(s)!.question,
      value: "Lotus",
    }); // businessName
    expect(isDraftReady(s)).toBe(false);
    expect(currentStep(s)?.question.id).toBe("agentName");
    s = builderReducer(s, {
      type: "answer",
      question: currentStep(s)!.question,
      value: "Linh",
    }); // agentName
    expect(isDraftReady(s)).toBe(true);
  });

  it("is not draft-ready right after a template start; still needs businessName and agentName", () => {
    let s = startedFromTemplate();
    expect(isDraftReady(s)).toBe(false);
    expect(currentStep(s)?.question.id).toBe("businessName");
    s = builderReducer(s, {
      type: "answer",
      question: currentStep(s)!.question,
      value: "Lotus",
    });
    expect(isDraftReady(s)).toBe(false);
    s = builderReducer(s, {
      type: "answer",
      question: currentStep(s)!.question,
      value: "Linh",
    });
    expect(isDraftReady(s)).toBe(true);
  });

  it("reaches complete once every question is answered or skipped", () => {
    expect(isComplete(answerAllUntil(started(), isComplete))).toBe(true);
  });

  it("hydrates an existing builder chatbot as fully answered", () => {
    const s = builderReducer(initialBuilderState, {
      type: "hydrate",
      profile: createProfile("hotel", "en"),
      chatbotId: "c1",
      finished: true,
    });
    expect(isComplete(s)).toBe(true);
    expect(s.chatbotId).toBe("c1");
    // Every question, including the ones a new agent is not asked.
    expect(s.answered).toEqual(
      expect.arrayContaining(["greeting", "rules", "replyLength"]),
    );
  });

  // Every question is asked, so the agent gets the owner's answers instead
  // of a preset for how it talks; channels stay last so activation follows.
  it("asks a new agent every question, ending with its channels", () => {
    const asked: string[] = [];
    answerAllUntil(started(), (x) => {
      const step = currentStep(x);
      if (step) asked.push(step.question.id);
      return isComplete(x);
    });
    expect(asked).toEqual([
      "businessType",
      "businessName",
      "agentName",
      "goals",
      "facts.services_prices",
      "openingHours",
      "facts.address",
      "facts.deposit_policy",
      "facts.payment_methods",
      "greeting",
      "difference",
      "personality",
      "formality",
      "collect",
      "handoffWhen",
      "rules",
      "unsure",
      "replyLength",
      "emoji",
      "addressStyle",
      "followUpQuestions",
      "afterHours",
      "channels",
    ]);
  });

  it("restart keeps chatbotId and clears everything else", () => {
    const withDraft = { ...started(), chatbotId: "c1" };
    const restarted = builderReducer(withDraft, { type: "restart" });
    expect(restarted).toEqual({ ...initialBuilderState, chatbotId: "c1" });
  });

  it("keeps chatbotId when starting a new template after a restart", () => {
    const restarted = builderReducer(
      { ...started(), chatbotId: "c1" },
      { type: "restart" },
    );
    const s = builderReducer(restarted, {
      type: "start",
      profile: createProfile("restaurant", "vi"),
      suggestion: null,
      source: "template",
    });
    expect(s.chatbotId).toBe("c1");
    expect(s.answered).toEqual(["businessType"]);
  });

  const a1 = { id: "a1", type: "FACEBOOK_ACCOUNT", name: "Lotus Spa" };
  const a2 = { id: "a2", type: "TELEGRAM_BOT", name: "Lotus Bot" };

  it("seeds linkedAccounts from the hydrate action", () => {
    const s = builderReducer(initialBuilderState, {
      type: "hydrate",
      profile: createProfile("hotel", "en"),
      chatbotId: "c1",
      finished: true,
      accounts: [a1, a2],
    });
    expect(s.linkedAccounts).toEqual([a1, a2]);
  });

  it("adds newly linked accounts without duplicates", () => {
    const s = { ...started(), linkedAccounts: [a1] };
    const linked = builderReducer(s, {
      type: "accountsLinked",
      accounts: [a1, a2],
    });
    expect(linked.linkedAccounts).toEqual([a1, a2]);
  });

  it("removes unlinked accounts by id", () => {
    const s = { ...started(), linkedAccounts: [a1, a2] };
    const unlinked = builderReducer(s, {
      type: "accountsUnlinked",
      ids: ["a1"],
    });
    expect(unlinked.linkedAccounts).toEqual([a2]);
  });

  it("keeps linkedAccounts across a restart, and across starting again", () => {
    const withAccounts = {
      ...started(),
      chatbotId: "c1",
      linkedAccounts: [a1],
    };
    const restarted = builderReducer(withAccounts, { type: "restart" });
    expect(restarted.linkedAccounts).toEqual([a1]);
    const s = builderReducer(restarted, {
      type: "start",
      profile: createProfile("restaurant", "vi"),
      suggestion: null,
      source: "template",
    });
    expect(s.linkedAccounts).toEqual([a1]);
  });
});

// #150, #156: answers given in free text earlier are not asked again.
describe("prefill from free text", () => {
  it("fills the business name from the opening description", () => {
    const s = builderReducer(initialBuilderState, {
      type: "start",
      profile: createProfile("ecommerce", "en"),
      suggestion: null,
      source: "describe",
      description: "We sell snacks online, the shop is called Kunmart.",
    });

    expect(s.profile!.businessName).toBe("Kunmart");
  });

  it("fills the return policy from the 'what makes you different' answer", () => {
    const start = builderReducer(initialBuilderState, {
      type: "start",
      profile: createProfile("ecommerce", "en"),
      suggestion: null,
      source: "template",
    });
    const atDifference = answerAllUntil(
      start,
      (x) => currentStep(x)?.question.id === "difference",
    );
    const s = builderReducer(atDifference, {
      type: "answer",
      question: currentStep(atDifference)!.question,
      value: "Handmade bags, 7-day returns",
    });

    expect(s.profile!.facts.return_policy).toBe("7-day returns");
  });
});

// The agent goes live after the last question a new agent is asked.
describe("activationAnchor", () => {
  it("is the channels question", () => {
    expect(activationAnchor(createProfile("restaurant", "vi"))).toBe(
      "channels",
    );
  });

  it("is the last interaction question for a personal assistant, which has no channels question", () => {
    expect(activationAnchor(createProfile("personal_scheduling", "en"))).toBe(
      "followUpQuestions",
    );
  });
});

describe("asksActivation", () => {
  // The description can answer the last questions before the owner reaches them.
  it("waits for every question, not only the last one", () => {
    const s = builderReducer(initialBuilderState, {
      type: "start",
      profile: createProfile("restaurant", "vi"),
      suggestion: null,
      source: "describe",
      answered: ["businessType", "businessName", "openingHours", "channels"],
    });
    const drafted = builderReducer(s, {
      type: "draftCreated",
      chatbotId: "bot-1",
    });
    expect(asksActivation(drafted)).toBe(false);
    const done = answerAllUntil(drafted, isComplete);
    expect(asksActivation(done)).toBe(true);
  });

  it("is never asked when reopening an agent", () => {
    const s = builderReducer(initialBuilderState, {
      type: "hydrate",
      profile: createProfile("hotel", "en"),
      chatbotId: "c1",
      finished: false,
    });
    expect(asksActivation(s)).toBe(false);
  });
});

// The skill and tool suggestions come right before the ask to activate.
describe("recommendations", () => {
  const ready = (): BuilderState => ({
    ...answerAllUntil(started(), (s) => currentStep(s) === null),
    chatbotId: "c1",
  });

  it("holds the ask to activate until the suggestions are answered", () => {
    expect(awaitsRecommendations(ready())).toBe(true);
    const added = builderReducer(ready(), { type: "recommended", added: 3 });
    expect(awaitsRecommendations(added)).toBe(false);
    expect(added.recommended).toBe(3);
  });

  it("asks again after a restart", () => {
    const added = builderReducer(ready(), { type: "recommended", added: 0 });
    expect(builderReducer(added, { type: "restart" }).recommended).toBeNull();
  });

  it("is never asked of a reopened agent", () => {
    expect(awaitsRecommendations({ ...ready(), source: "hydrate" })).toBe(
      false,
    );
  });
});

// What the shop already uses is asked first, so the tools follow it.
describe("software the shop uses", () => {
  const ready = (): BuilderState => ({
    ...answerAllUntil(started(), (s) => currentStep(s) === null),
    chatbotId: "c1",
  });

  it("is asked before the suggestions and keeps the answer", () => {
    expect(awaitsUses(ready())).toBe(true);
    const answered = builderReducer(ready(), {
      type: "uses",
      uses: "KiotViet",
    });
    expect(awaitsUses(answered)).toBe(false);
    expect(answered.uses).toBe("KiotViet");
  });

  it("asks again after a restart", () => {
    const answered = builderReducer(ready(), { type: "uses", uses: "" });
    expect(builderReducer(answered, { type: "restart" }).uses).toBeNull();
  });

  it("is never asked of a reopened agent", () => {
    expect(awaitsUses({ ...ready(), source: "hydrate" })).toBe(false);
  });
});

describe("orders switched off", () => {
  const takingOrders = (enabled: boolean): BuilderState => {
    const state = builderReducer(initialBuilderState, {
      type: "ordersEnabled",
      enabled,
    });

    return builderReducer(state, {
      type: "start",
      profile: { ...createProfile("ecommerce", "vi"), goals: ["take_orders"] },
      suggestion: null,
      source: "describe",
    });
  };
  const asked = (state: BuilderState) =>
    steps(state.profile!, false, state).map((s) => s.question.id);

  it("does not ask who closes an order", () => {
    expect(asked(takingOrders(true))).toContain("closeOrders");
    expect(asked(takingOrders(false))).not.toContain("closeOrders");
  });

  it("keeps the switch across a restart", () => {
    const restarted = builderReducer(takingOrders(false), { type: "restart" });

    expect(restarted.ordersEnabled).toBe(false);
  });
});

// #1009 review: a learned answer the owner changes is no longer "from" the channel.
describe("learned source tags", () => {
  const learned = (): BuilderState => {
    const profile = { ...createProfile("beauty", "vi"), businessName: "Mộc" };
    return builderReducer(initialBuilderState, {
      type: "start",
      profile,
      suggestion: null,
      source: "learn",
      answered: ["businessType", "businessName"],
      learnSources: {
        businessName: { source: "page", quote: "Mộc Skincare" },
        "facts.opening_hours": { source: "chat", quote: "8h đến 21h" },
      },
    });
  };
  const question = (s: BuilderState, id: string) =>
    steps(s.profile!, false, s).find((x) => x.question.id === id)!.question;

  it("keeps the tag when the answer is confirmed unchanged", () => {
    const s = learned();
    const next = builderReducer(s, {
      type: "answer",
      question: question(s, "businessName"),
      value: "Mộc",
    });
    expect(next.learnSources.businessName).toBeDefined();
  });

  it("drops the tag of an answer the owner changes or skips", () => {
    const s = learned();
    const edited = builderReducer(s, {
      type: "answer",
      question: question(s, "businessName"),
      value: "Mộc Spa",
    });
    expect(edited.learnSources.businessName).toBeUndefined();
    expect(edited.learnSources["facts.opening_hours"]).toBeDefined();
    const fact = steps(s.profile!, false, s).find((x) =>
      x.question.id.startsWith("facts."),
    )!.question;
    const tagged = {
      ...s,
      learnSources: {
        ...s.learnSources,
        [fact.id]: { source: "chat" as const, quote: "Dạ" },
      },
    };
    const skipped = builderReducer(tagged, { type: "skip", question: fact });
    expect(skipped.learnSources[fact.id]).toBeUndefined();
  });

  it("drops every tag when the business type changes", () => {
    const s = learned();
    const next = builderReducer(s, {
      type: "answer",
      question: question(s, "businessType"),
      value: "restaurant",
    });
    expect(next.learnSources).toEqual({});
  });
});

describe("answer later", () => {
  it("keeps the preset goals when the goals question is skipped", () => {
    const s = startedFromTemplate();
    const goals = steps(s.profile!).find((x) => x.question.id === "goals")!;
    const skipped = builderReducer(s, {
      type: "skip",
      question: goals.question,
    });
    expect(skipped.profile!.goals).toEqual(s.profile!.goals);
    expect(skipped.profile!.goals.length).toBeGreaterThan(0);
  });

  it("reopens an agent on the first question the owner hasn't answered", () => {
    const s = builderReducer(initialBuilderState, {
      type: "hydrate",
      profile: {
        ...createProfile("beauty", "vi"),
        answered: ["businessType", "businessName", "agentName"],
      },
      chatbotId: "c1",
      finished: false,
    });
    expect(s.answered).toEqual(
      expect.arrayContaining(["businessType", "businessName", "agentName"]),
    );
    // The free-text hours are asked through the hours picker instead.
    expect(s.answered).toContain("facts.opening_hours");
    expect(s.answered).not.toContain("openingHours");
    expect(currentStep(s)?.question.id).not.toBe("agentName");
    expect(isComplete(s)).toBe(false);
  });

  it("saves what the owner answered with the profile", () => {
    const s = builderReducer(startedFromTemplate(), {
      type: "answer",
      question: steps(startedFromTemplate().profile!).find(
        (x) => x.question.id === "businessName",
      )!.question,
      value: "Mộc",
    });
    expect(savedProfile(s)?.answered).toEqual(["businessType", "businessName"]);
  });
});
