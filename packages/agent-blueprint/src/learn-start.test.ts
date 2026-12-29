import { describe, expect, it } from "vitest";
import { learnStart, type LearnDraft } from "./learn-start";

const fact = (value: string, quote: string, source: "page" | "chat") => ({
  value,
  quote,
  source,
  accountId: "acc-1",
  escalated: false,
});

const draft: LearnDraft = {
  answers: {
    business_type: { type: "choice", choice: "restaurant", confidence: 0.97 },
    personality: { type: "choice", choice: "warm", confidence: 0.93 },
    formality: { type: "choice", choice: "balanced", confidence: 0.4 },
  },
  facts: {
    business_name: fact("Mây", "Quán cà phê Mây", "page"),
    opening_hours: fact("7h đến 22h", "Dạ quán mở 7h đến 22h ạ", "chat"),
    // A restaurant asks for no shipping fee: dropped, no source either.
    payment_methods: fact("chuyển khoản", "Chị chuyển khoản giúp em", "chat"),
  },
  greeting: "Dạ Mây chào anh chị ạ!",
  escalated: [],
};

describe("learnStart", () => {
  it("fills what the channels showed, with where each answer came from", () => {
    const { profile, answered, sources } = learnStart(draft, "vi");
    expect(profile.businessType).toBe("restaurant");
    expect(profile.businessName).toBe("Mây");
    expect(profile.facts.opening_hours).toBe("7h đến 22h");
    expect(profile.greeting).toBe("Dạ Mây chào anh chị ạ!");
    expect(answered).toEqual(
      expect.arrayContaining([
        "businessType",
        "businessName",
        "facts.opening_hours",
        "greeting",
      ]),
    );
    expect(answered).not.toContain("formality");
    expect(sources.businessName).toEqual({
      source: "page",
      quote: "Quán cà phê Mây",
    });
    expect(sources["facts.opening_hours"]).toEqual({
      source: "chat",
      quote: "Dạ quán mở 7h đến 22h ạ",
    });
  });

  it("starts an unsure draft with nothing answered but the facts it read", () => {
    const { answered, understood } = learnStart(
      { answers: {}, facts: {}, greeting: "", escalated: [] },
      "vi",
    );
    expect(understood).toBe(false);
    expect(answered).toEqual([]);
  });

  it("reads a malformed draft as empty", () => {
    const { answered } = learnStart(null, "vi");
    expect(answered).toEqual([]);
  });
});
