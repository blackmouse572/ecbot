import { describe, expect, it } from "vitest";
import { createProfile, agentProfileSchema } from "./profile";
import { buildQuestionGroups, newAgentQuestionGroups } from "./questions";
import { unansweredQuestions } from "./unanswered";

const newIds = (p: ReturnType<typeof createProfile>) =>
  newAgentQuestionGroups(p).flatMap((g) => g.questions.map((q) => q.id));
const allIds = (p: ReturnType<typeof createProfile>) => {
  const asked = new Set(newIds(p));
  return buildQuestionGroups(p)
    .flatMap((g) => g.questions.map((q) => q.id))
    .filter((id) => asked.has(id));
};

describe("unansweredQuestions", () => {
  it("counts an agent saved before answers were tracked as fully answered", () => {
    expect(unansweredQuestions(createProfile("ecommerce", "vi"))).toEqual([]);
  });

  it("lists the questions the owner has not answered, in catalog order", () => {
    const base = createProfile("ecommerce", "vi");
    const ids = allIds(base);
    const profile = { ...base, answered: ids.slice(0, 3) };
    expect(unansweredQuestions(profile)).toEqual(ids.slice(3));
  });

  it("counts only what the builder asks, so a finished new agent has none left", () => {
    const base = createProfile("beauty", "vi");
    expect(unansweredQuestions({ ...base, answered: newIds(base) })).toEqual(
      [],
    );
  });

  it("ignores answered ids the profile no longer asks", () => {
    const base = createProfile("ecommerce", "vi");
    const ids = allIds(base);
    expect(
      unansweredQuestions({ ...base, answered: [...ids, "facts.gone"] }),
    ).toEqual([]);
  });
});

describe("agentProfileSchema answered", () => {
  it("accepts the list of answered question ids", () => {
    const profile = {
      ...createProfile("beauty", "vi"),
      answered: ["agentName"],
    };
    expect(agentProfileSchema.safeParse(profile).success).toBe(true);
  });
});
