import { describe, expect, it } from "vitest";
import {
  EMPTY_SUGGESTION,
  applySuggestion,
  buildExtractFields,
  buildSuggestQuestions,
  confidenceLevel,
  readSuggestAnswers,
} from "./suggest";
import { agentProfileSchema } from "./profile";

describe("buildSuggestQuestions", () => {
  const businessTypeQuestion = () => {
    const question = buildSuggestQuestions().business_type;
    if (question.type !== "choice") {
      throw new Error("business_type must be a choice question");
    }
    return question;
  };

  it("asks one choice for type, personality, formality and a noul per goal and rule", () => {
    const q = buildSuggestQuestions();
    expect(businessTypeQuestion().type).toBe("choice");
    expect(Object.keys(businessTypeQuestion().criteria)).toHaveLength(22);
    const goalTakeOrders = q["goal__take_orders"] as { type: string };
    expect(goalTakeOrders.type).toBe("noul");
    const ruleNoMedicalAdvice = q["rule__no_medical_advice"] as {
      type: string;
    };
    expect(ruleNoMedicalAdvice.type).toBe("noul");
    expect(JSON.stringify(q)).not.toContain("—");
  });

  // #623: text details moved to /decision/extract, which a chat model answers.
  it("does not send text questions to system-one", () => {
    const q = buildSuggestQuestions();
    expect(Object.keys(q).some((id) => id.startsWith("text__"))).toBe(false);
    expect(JSON.stringify(q)).not.toContain('"type":"text"');
  });

  it("builds the detail prompts for the extract endpoint", () => {
    const fields = buildExtractFields();
    expect(fields.business_name).toContain("business called");
    expect(fields.opening_hours).toContain("opening hours");
    expect(fields.offerings).toContain("products, dishes or services");
    expect(Object.keys(fields)).toEqual([
      "business_name",
      "opening_hours",
      "address",
      "offerings",
      "delivery",
      "payment_methods",
    ]);
  });

  it("leaves Other for the picker, not the classifier", () => {
    const criteria = businessTypeQuestion().criteria;
    expect(criteria.other).toBeUndefined();
    expect(criteria.restaurant).toBeDefined();
  });

  it("uses the withArticle helper for business_type criteria", () => {
    const criteria = businessTypeQuestion().criteria;
    expect(criteria.ecommerce).toBe("An online shop talking to customers");
    expect(criteria.beauty).toBe("A beauty salon or spa talking to customers");
  });
});

describe("readSuggestAnswers", () => {
  it("maps answers and ignores missing or malformed ones", () => {
    const s = readSuggestAnswers({
      business_type: { type: "choice", choice: "beauty", confidence: 0.95 },
      formality: { type: "noul", noul: 0.3 } as never,
      goal__book_appointments: { type: "noul", noul: 0.92 },
      rule__no_medical_advice: { type: "noul", noul: 0.7 },
    });
    expect(s.businessType).toEqual({ value: "beauty", confidence: 0.95 });
    expect(s.formality).toBeNull();
    expect(s.goals.book_appointments).toBe(0.92);
    expect(s.rules.no_medical_advice).toBe(0.7);
  });

  it("rejects a choice that is not a known id", () => {
    expect(
      readSuggestAnswers({
        business_type: { type: "choice", choice: "casino", confidence: 1 },
      }).businessType,
    ).toBeNull();
  });

  it("does not settle on Other from a model answer", () => {
    expect(
      readSuggestAnswers({
        business_type: { type: "choice", choice: "other", confidence: 1 },
      }).businessType,
    ).toBeNull();
  });

  it("returns EMPTY_SUGGESTION when answers is null without throwing", () => {
    const s = readSuggestAnswers(null as never);
    expect(s).toEqual(EMPTY_SUGGESTION);
  });

  it("returns EMPTY_SUGGESTION when answers is undefined without throwing", () => {
    const s = readSuggestAnswers(undefined as never);
    expect(s).toEqual(EMPTY_SUGGESTION);
  });

  it("ignores entries that are null", () => {
    const s = readSuggestAnswers({ business_type: null as never });
    expect(s.businessType).toBeNull();
  });

  it("drops unknown goal and rule ids", () => {
    const s = readSuggestAnswers({
      rule__not_a_real_rule: { type: "noul", noul: 0.9 },
      goal__nope: { type: "noul", noul: 0.9 },
    });
    expect(s.rules).toEqual({});
    expect(s.goals).toEqual({});
  });

  it("clamps numbers to valid ranges", () => {
    const s = readSuggestAnswers({
      goal__take_orders: { type: "noul", noul: 1.7 },
      rule__no_medical_advice: { type: "noul", noul: -0.5 },
      business_type: { type: "choice", choice: "beauty", confidence: -2 },
      personality: { type: "choice", choice: "warm", confidence: 2.5 },
    });
    expect(s.goals.take_orders).toBe(1);
    expect(s.rules.no_medical_advice).toBeUndefined();
    expect(s.businessType?.confidence).toBe(0);
    expect(s.personality?.confidence).toBe(1);
  });

  it("drops NaN and Infinity noul values", () => {
    const s = readSuggestAnswers({
      goal__take_orders: { type: "noul", noul: NaN },
      rule__no_medical_advice: { type: "noul", noul: Infinity },
    });
    expect(s.goals).toEqual({});
    expect(s.rules).toEqual({});
  });
});

describe("readSuggestAnswers: texts", () => {
  it("keeps stated texts, trimmed, and drops empty or malformed ones", () => {
    const s = readSuggestAnswers({}, {
      business_name: "  Mây  ",
      address: "",
      offerings: 42 as never,
      nope: "x",
    } as never);
    expect(s.texts).toEqual({ business_name: "Mây" });
  });

  it("cuts a text to the profile's limits", () => {
    const s = readSuggestAnswers(
      {},
      {
        business_name: "x".repeat(500),
        offerings: "y".repeat(5000),
      },
    );
    expect(s.texts.business_name).toHaveLength(120);
    expect(s.texts.offerings).toHaveLength(1000);
  });
});

describe("applySuggestion", () => {
  it("fills the name and the facts the business type asks for", () => {
    const p = applySuggestion(
      {
        ...EMPTY_SUGGESTION,
        businessType: { value: "beauty", confidence: 0.95 },
        texts: {
          business_name: "Lan Spa",
          offerings: "Gội đầu 80k",
          address: "12 Lê Lợi",
          delivery: "Ship toàn quốc",
        },
      },
      "vi",
    )!;
    expect(p.businessName).toBe("Lan Spa");
    expect(p.facts).toEqual({
      services_prices: "Gội đầu 80k",
      address: "12 Lê Lợi",
    });
  });

  it("returns null when the business type is not confident enough", () => {
    expect(applySuggestion(EMPTY_SUGGESTION, "vi")).toBeNull();
    expect(
      applySuggestion(
        {
          ...EMPTY_SUGGESTION,
          businessType: { value: "beauty", confidence: 0.4 },
        },
        "vi",
      ),
    ).toBeNull();
  });

  it("starts from the preset and adds likely goals and rules", () => {
    const p = applySuggestion(
      {
        ...EMPTY_SUGGESTION,
        businessType: { value: "beauty", confidence: 0.95 },
        personality: { value: "premium", confidence: 0.8 },
        goals: { take_orders: 0.9, qualify_leads: 0.2, manage_schedule: 0.99 },
        rules: { no_competitors: 0.6 },
      },
      "vi",
    )!;
    expect(p.businessType).toBe("beauty");
    expect(p.goals).toContain("book_appointments");
    expect(p.goals).toContain("take_orders");
    expect(p.goals).not.toContain("qualify_leads");
    expect(p.goals).not.toContain("manage_schedule");
    expect(p.rules).toContain("no_competitors");
    expect(p.personality).toEqual(["premium"]);
  });

  it("output passes agentProfileSchema validation even with malformed answers", () => {
    const answers = readSuggestAnswers({
      business_type: { type: "choice", choice: "beauty", confidence: 0.95 },
      rule__not_a_real_rule: { type: "noul", noul: 0.9 },
      goal__take_orders: { type: "noul", noul: 0.8 },
    });
    const profile = applySuggestion(answers, "en")!;
    expect(() => agentProfileSchema.parse(profile)).not.toThrow();
  });
});

describe("confidenceLevel", () => {
  it("uses the 0.9 and 0.5 thresholds", () => {
    expect(confidenceLevel(0.9)).toBe("auto");
    expect(confidenceLevel(0.5)).toBe("check");
    expect(confidenceLevel(0.49)).toBe("none");
  });
});
