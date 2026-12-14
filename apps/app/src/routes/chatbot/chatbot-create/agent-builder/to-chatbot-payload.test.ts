import { compileFollowupRules, createProfile } from "@repo/agent-blueprint";
import { describe, expect, it } from "vitest";
import { toChatbotPayload } from "./to-chatbot-payload";

describe("toChatbotPayload", () => {
  const profile = {
    ...createProfile("beauty", "vi"),
    businessName: "Lotus",
    agentName: "Linh",
    greeting: "Chào bạn!",
  };

  it("maps builder answers onto a full create payload", () => {
    const body = toChatbotPayload(profile, "Closed Mondays");
    expect(body).toMatchObject({
      name: "Linh",
      type: "beauty",
      primaryLanguage: "vi",
      deferedLanguage: "vi",
      welcomeMessage: "Chào bạn!",
      agentProfile: profile,
      extraInstructions: "Closed Mondays",
      autoRead: true,
      typingIndicator: true,
      accounts: [],
    });
    expect(body.modelTextName).toBeTruthy();
  });

  it("keeps fields the builder does not own when a base is given", () => {
    const body = toChatbotPayload(profile, "", {
      guardrailEnabled: true,
      modelTextName: "openai/gpt-5.4",
    } as never);
    expect(body.guardrailEnabled).toBe(true);
    expect(body.modelTextName).toBe("openai/gpt-5.4");
  });

  // Fix round 3: account membership never travels through this payload;
  // only the guarded link/unlink endpoints change it (apps/api
  // ChatbotService.linkBatchAccounts). The builder's own create/update
  // bodies must always send an empty accounts array, even when a base
  // (e.g. a reopened chatbot's existing linked accounts) would otherwise
  // reintroduce them, so autosave can never race a link/unlink and drop it.
  it("always sends an empty accounts array, even when the base has linked accounts", () => {
    expect(toChatbotPayload(profile, "").accounts).toEqual([]);
    const base = { accounts: ["a1", "a2"] } as never;
    expect(toChatbotPayload(profile, "", base).accounts).toEqual([]);
  });

  it("falls back to the business name, then a default name", () => {
    expect(toChatbotPayload({ ...profile, agentName: "" }, "").name).toBe(
      "Lotus",
    );
    expect(
      toChatbotPayload({ ...profile, agentName: "", businessName: "" }, "")
        .name,
    ).toBe("Agent");
  });

  it("keeps the chatbot's existing name, falling back to the builder's name", () => {
    expect(
      toChatbotPayload(profile, "", { name: "Front desk bot" } as never).name,
    ).toBe("Front desk bot");
    expect(toChatbotPayload(profile, "").name).toBe("Linh");
  });

  it("keeps the chatbot's existing primary language, falling back to the builder's language", () => {
    expect(
      toChatbotPayload(profile, "", { primaryLanguage: "en" } as never)
        .primaryLanguage,
    ).toBe("en");
    expect(toChatbotPayload(profile, "").primaryLanguage).toBe("vi");
  });

  it("keeps the chatbot's welcome message unless the builder has a greeting", () => {
    const base = { welcomeMessage: "Hi from settings" } as never;
    expect(
      toChatbotPayload({ ...profile, greeting: "  " }, "", base).welcomeMessage,
    ).toBe("Hi from settings");
    expect(toChatbotPayload(profile, "", base).welcomeMessage).toBe(
      "Chào bạn!",
    );
    expect(
      toChatbotPayload({ ...profile, greeting: "" }, "").welcomeMessage,
    ).toBe("");
  });

  it("keeps the chatbot's existing fallback language, defaulting to the primary language when there is none", () => {
    expect(
      toChatbotPayload(profile, "", { deferedLanguage: "en" } as never)
        .deferedLanguage,
    ).toBe("en");
    expect(toChatbotPayload(profile, "").deferedLanguage).toBe("vi");
  });

  // The same payload creates the draft chatbot, and create requires every
  // non-nullable chatbot field (apps/api chatbot.entity.ts). So each one
  // must be present, with no base given.
  it("always sends every non-nullable editable chatbot field, even with no base", () => {
    const body = toChatbotPayload(profile, "");
    const nonNullableEditableFields = [
      "name",
      "type",
      "primaryLanguage",
      "modelTextName",
      "modelTemperature",
      "autoRead",
      "typingIndicator",
      "guardrailEnabled",
      "guardrailModelEnabled",
      "guardrailEscalateOnBlock",
      "handoffFallbackThreshold",
    ] as const;
    for (const field of nonNullableEditableFields) {
      expect(
        body[field as keyof typeof body],
        `${field} must not be undefined`,
      ).not.toBeUndefined();
    }
  });

  it("mirrors the entity's default handoffFallbackThreshold when there is no base", () => {
    expect(toChatbotPayload(profile, "").handoffFallbackThreshold).toBe(3);
  });

  it("keeps the chatbot's existing handoff fallback threshold when a base is given", () => {
    expect(
      toChatbotPayload(profile, "", { handoffFallbackThreshold: 5 } as never)
        .handoffFallbackThreshold,
    ).toBe(5);
  });

  // Agents know when to check in without the owner writing rules.
  it("prefills the default follow-up rules when the chatbot has none", () => {
    expect(toChatbotPayload(profile, "").followupRules).toBe(
      compileFollowupRules(profile),
    );
    expect(
      toChatbotPayload(profile, "", { followupRules: "  " } as never)
        .followupRules,
    ).toBe(compileFollowupRules(profile));
  });

  it("keeps follow-up rules the owner wrote", () => {
    expect(
      toChatbotPayload(profile, "", {
        followupRules: "Call after 2 days",
      } as never).followupRules,
    ).toBe("Call after 2 days");
  });

  it("updates the default follow-up rules when the builder's goals change", () => {
    const before = {
      ...profile,
      goals: ["answer_questions"],
    } as typeof profile;
    const base = {
      followupRules: compileFollowupRules(before),
      agentProfile: before,
    } as never;
    expect(toChatbotPayload(profile, "", base).followupRules).toBe(
      compileFollowupRules(profile),
    );
  });
});
