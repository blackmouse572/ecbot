import { describe, expect, it } from "vitest";
import { BUSINESS_TYPES } from "./business-types";
import { createProfile, type AgentProfile } from "./profile";
import {
  allTranslationKeys,
  buildQuestionGroups,
  newAgentQuestionGroups,
  readAnswer,
  writeAnswer,
} from "./questions";

const ids = (p: AgentProfile) =>
  buildQuestionGroups(p).flatMap((g) => g.questions.map((q) => q.id));

const question = (p: AgentProfile, id: string) =>
  buildQuestionGroups(p)
    .flatMap((g) => g.questions)
    .find((q) => q.id === id)!;

describe("buildQuestionGroups", () => {
  it("gives the name and difference questions examples for the chosen business type", () => {
    const shop = createProfile("ecommerce", "vi");
    expect(question(shop, "businessName").placeholderKey).toBe(
      "agentBuilder.examples.ecommerce.businessName",
    );
    expect(question(shop, "difference").placeholderKey).toBe(
      "agentBuilder.examples.ecommerce.difference",
    );
    expect(
      question(createProfile("personal_email", "en"), "difference")
        .placeholderKey,
    ).toBe("agentBuilder.examples.personal_email.difference");
  });

  it("uses the personal greeting example for personal types", () => {
    expect(
      question(createProfile("beauty", "vi"), "greeting").placeholderKey,
    ).toBe("agentBuilder.questions.greeting.placeholder");
    expect(
      question(createProfile("personal_tasks", "vi"), "greeting")
        .placeholderKey,
    ).toBe("agentBuilder.questions.greeting.placeholderPersonal");
  });

  it("lists every per-type example key for translation", () => {
    const keys = allTranslationKeys();
    for (const t of BUSINESS_TYPES) {
      expect(keys).toContain(`agentBuilder.examples.${t.id}.difference`);
      if (!t.personal)
        expect(keys).toContain(`agentBuilder.examples.${t.id}.businessName`);
    }
    expect(keys).toContain(
      "agentBuilder.questions.greeting.placeholderPersonal",
    );
  });

  it("asks about a complete order when an order-taking goal is selected", () => {
    const shop = createProfile("ecommerce", "vi");
    expect(question(shop, "collect").askKey).toBe(
      "agentBuilder.questions.collect.askOrder",
    );
    const leads = {
      ...createProfile("finance", "vi"),
      goals: ["answer_questions" as const],
    };
    expect(question(leads, "collect").askKey).toBe(
      "agentBuilder.questions.collect.ask",
    );
  });

  // #288: only an agent that takes orders is asked what follows a placed one.
  it("asks what happens after a tool-placed order only when the agent takes orders", () => {
    const shop = createProfile("ecommerce", "en");
    expect(ids({ ...shop, goals: ["take_orders"] })).toContain("placedOrders");
    expect(ids({ ...shop, goals: ["answer_questions"] })).not.toContain(
      "placedOrders",
    );
    const process = buildQuestionGroups({
      ...createProfile("ecommerce", "en"),
      goals: ["take_orders"],
    }).find((g) => g.id === "process");
    expect(process?.questions.map((q) => q.id)).toEqual([
      "collect",
      "handoffWhen",
      "placedOrders",
      "closeOrders",
    ]);
  });

  // Quản lý đơn hàng off: Ecbot saves no orders, so nothing to ask about closing them.
  it("leaves out who closes an order when the workspace turned orders off", () => {
    const shop = {
      ...createProfile("ecommerce", "en"),
      goals: ["take_orders" as const],
    };
    const asked = (options?: { ordersEnabled?: boolean }) =>
      buildQuestionGroups(shop, options).flatMap((g) =>
        g.questions.map((q) => q.id),
      );
    expect(asked()).toContain("closeOrders");
    expect(asked({ ordersEnabled: false })).not.toContain("closeOrders");
    expect(asked({ ordersEnabled: false })).toContain("placedOrders");
    expect(
      newAgentQuestionGroups(shop, { ordersEnabled: false }).flatMap((g) =>
        g.questions.map((q) => q.id),
      ),
    ).not.toContain("closeOrders");
  });

  // #256: the basics come first; everything after them has a preset default.
  it("asks the basics first, then the groups that refine them", () => {
    expect(
      buildQuestionGroups(createProfile("beauty", "vi")).map((g) => g.id),
    ).toEqual([
      "identity",
      "facts",
      "essence",
      "moreFacts",
      "process",
      "rules",
      "interaction",
    ]);
  });

  it("keeps identity to the type, the names, the channels and the goals", () => {
    const identity = buildQuestionGroups(
      createProfile("restaurant", "vi"),
    ).find((g) => g.id === "identity")!;
    expect(identity.questions.map((q) => q.id)).toEqual([
      "businessType",
      "businessName",
      "agentName",
      "channels",
      "goals",
    ]);
  });

  it("asks the type's two key facts with the basics, and the rest later", () => {
    const groups = buildQuestionGroups(createProfile("restaurant", "vi"));
    expect(
      groups.find((g) => g.id === "facts")!.questions.map((q) => q.id),
    ).toEqual(["facts.opening_hours", "facts.address"]);
    expect(
      groups.find((g) => g.id === "moreFacts")!.questions.map((q) => q.id),
    ).toEqual([
      "openingHours",
      "facts.menu_highlights",
      "facts.reservation_policy",
      "facts.delivery",
      "facts.payment_methods",
    ]);
    expect(groups.find((g) => g.id === "essence")!.questions[0]!.id).toBe(
      "greeting",
    );
  });

  // #289: every business type gets the weekly hours, also those without an hours fact.
  it("asks the weekly hours of business types without an hours fact", () => {
    const more = buildQuestionGroups(createProfile("hotel", "en")).find(
      (g) => g.id === "moreFacts",
    )!;
    expect(more.questions[0]).toMatchObject({
      id: "openingHours",
      kind: "hours",
      path: { field: "openingHours" },
    });
  });

  it("hides the address style question unless the language is Vietnamese", () => {
    expect(ids(createProfile("beauty", "vi"))).toContain("addressStyle");
    expect(ids(createProfile("beauty", "en"))).not.toContain("addressStyle");
  });

  it("hides customer-facing questions for personal types", () => {
    const personal = ids(createProfile("personal_scheduling", "en"));
    [
      "channels",
      "collect",
      "handoffWhen",
      "afterHours",
      "openingHours",
    ].forEach((id) => expect(personal).not.toContain(id));
    expect(
      buildQuestionGroups(createProfile("personal_scheduling", "en")).map(
        (g) => g.id,
      ),
    ).not.toContain("process");
  });

  it("shows the business placeholder only on the business name question, not the owner name", () => {
    const nameQ = (type: Parameters<typeof createProfile>[0]) =>
      buildQuestionGroups(createProfile(type, "en"))
        .flatMap((g) => g.questions)
        .find((q) => q.id === "businessName")!;
    expect(nameQ("beauty").placeholderKey).toBe(
      "agentBuilder.examples.beauty.businessName",
    );
    expect(nameQ("personal_scheduling").placeholderKey).toBeUndefined();
  });

  it("gives every question an ask and a lead key, using the owner-name pair for personal types", () => {
    const q = (type: Parameters<typeof createProfile>[0], id: string) =>
      buildQuestionGroups(createProfile(type, "en"))
        .flatMap((g) => g.questions)
        .find((x) => x.id === id)!;
    expect(q("beauty", "businessName").askKey).toBe(
      "agentBuilder.questions.businessName.ask",
    );
    expect(q("beauty", "businessName").leadKey).toBe(
      "agentBuilder.questions.businessName.lead",
    );
    expect(q("personal_scheduling", "businessName").askKey).toBe(
      "agentBuilder.questions.ownerName.ask",
    );
    expect(q("personal_scheduling", "businessName").leadKey).toBe(
      "agentBuilder.questions.ownerName.lead",
    );
    expect(q("beauty", "channels").askKey).toBe(
      "agentBuilder.questions.channels.ask",
    );
  });

  it("gives fact questions their own title as the ask, and the shared factLead key as the lead", () => {
    const facts = buildQuestionGroups(createProfile("restaurant", "vi")).find(
      (g) => g.id === "facts",
    )!;
    for (const fact of facts.questions.filter(
      (q) => q.path.field === "facts",
    )) {
      expect(fact.askKey).toBe(fact.titleKey);
      expect(fact.leadKey).toBe("agentBuilder.ui.factLead");
    }
  });

  it("offers personal goals to personal types and business goals to SMB types", () => {
    const goalsQ = (p: AgentProfile) =>
      buildQuestionGroups(p)
        .flatMap((g) => g.questions)
        .find((q) => q.id === "goals")!;
    expect(
      goalsQ(createProfile("beauty", "vi")).choices!.map((c) => c.value),
    ).not.toContain("manage_schedule");
    expect(
      goalsQ(createProfile("personal_tasks", "en")).choices!.map(
        (c) => c.value,
      ),
    ).toContain("track_tasks");
  });
});

describe("readAnswer / writeAnswer", () => {
  it("reads and writes fact paths", () => {
    const p = writeAnswer(
      createProfile("beauty", "vi"),
      { field: "facts", fact: "opening_hours" },
      "9h-21h",
    );
    expect(readAnswer(p, { field: "facts", fact: "opening_hours" })).toBe(
      "9h-21h",
    );
  });

  it("reads fixed and custom collect fields as one list and writes them back apart", () => {
    const p = writeAnswer(createProfile("beauty", "vi"), { field: "collect" }, [
      "name",
      "Deadline",
      "phone",
    ]);
    expect(p.collect).toEqual(["name", "phone"]);
    expect(p.customCollect).toEqual(["Deadline"]);
    expect(readAnswer(p, { field: "collect" })).toEqual([
      "name",
      "phone",
      "Deadline",
    ]);
  });

  it("reads and writes a custom address style as its two words, and a fixed pick clears them", () => {
    const words = { self: "Shop", customer: "ba mẹ" };
    const p = writeAnswer(
      createProfile("beauty", "vi"),
      { field: "addressStyle" },
      words,
    );
    expect(p.addressStyle).toBe("custom");
    expect(p.customAddressStyle).toEqual(words);
    expect(readAnswer(p, { field: "addressStyle" })).toEqual(words);
    const fixed = writeAnswer(p, { field: "addressStyle" }, "minh_ban");
    expect(fixed.addressStyle).toBe("minh_ban");
    expect(fixed.customAddressStyle).toBeUndefined();
  });

  it("keeps a custom address style when the business type changes", () => {
    const words = { self: "Shop", customer: "ba mẹ" };
    const p = writeAnswer(
      writeAnswer(
        createProfile("beauty", "vi"),
        { field: "addressStyle" },
        words,
      ),
      { field: "businessType" },
      "fashion",
    );
    expect(p.customAddressStyle).toEqual(words);
  });

  it("re-applies presets when the business type changes", () => {
    const p = writeAnswer(
      createProfile("beauty", "vi"),
      { field: "businessType" },
      "restaurant",
    );
    expect(p.goals).toContain("reservations");
  });
});

describe("allTranslationKeys", () => {
  it("covers every question, choice, fact and group key without duplicates", () => {
    const keys = allTranslationKeys();
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("agentBuilder.questions.goals.title");
    expect(keys).toContain("agentBuilder.goals.take_orders");
    expect(keys).toContain("agentBuilder.facts.menu_highlights.placeholder");
    expect(keys).toContain("agentBuilder.types.personal_crm");
    expect(keys).toContain("agentBuilder.groups.interaction");
  });

  it("covers every key that buildQuestionGroups can emit, for every type and language", () => {
    const known = new Set(allTranslationKeys());
    const missing = new Set<string>();
    for (const type of BUSINESS_TYPES) {
      for (const lang of ["vi", "en"]) {
        for (const group of buildQuestionGroups(createProfile(type.id, lang))) {
          const keys = [
            group.titleKey,
            ...group.questions.flatMap((q) => [
              q.titleKey,
              q.askKey,
              q.leadKey,
              q.descriptionKey,
              q.placeholderKey,
              ...(q.choices ?? []).map((c) => c.labelKey),
            ]),
          ];
          keys
            // `agentBuilder.ui.*` keys (e.g. the shared fact leadKey) are the
            // app layer's responsibility: apps/app's own i18n-keys.test.ts
            // covers them via BUILDER_UI_KEYS.
            .filter(
              (k): k is string =>
                !!k && !k.startsWith("agentBuilder.ui.") && !known.has(k),
            )
            .forEach((k) => missing.add(k));
        }
      }
    }
    expect([...missing]).toEqual([]);
  });
});

// Agent v2's short set left out how the agent talks, which made new agents
// reply badly; a new agent now asks every question, channels last.
describe("newAgentQuestionGroups", () => {
  const asked = (p: AgentProfile) =>
    newAgentQuestionGroups(p).map((g) => [g.id, g.questions.map((q) => q.id)]);

  it("asks about the business, every fact, how it talks, then where it replies", () => {
    expect(asked(createProfile("cosmetics", "vi"))).toEqual([
      ["identity", ["businessType", "businessName", "agentName", "goals"]],
      [
        "facts",
        [
          "facts.skin_types",
          "facts.authenticity",
          "openingHours",
          "facts.shipping_fee",
          "facts.return_policy",
          "facts.payment_methods",
        ],
      ],
      ["essence", ["greeting", "difference", "personality", "formality"]],
      ["process", ["collect", "handoffWhen", "placedOrders", "closeOrders"]],
      ["rules", ["rules", "unsure"]],
      [
        "interaction",
        [
          "replyLength",
          "emoji",
          "addressStyle",
          "followUpQuestions",
          "afterHours",
        ],
      ],
      ["activate", ["channels"]],
    ]);
  });

  // Structured hours are the source of truth (#289), so a type whose facts
  // ask for the hours in words gets the picker in that place, once.
  it("asks the opening hours once, with the picker in place of the hours fact", () => {
    const facts = newAgentQuestionGroups(createProfile("beauty", "vi")).find(
      (g) => g.id === "facts",
    )!;
    expect(facts.questions.map((q) => q.id)).toEqual([
      "facts.services_prices",
      "openingHours",
      "facts.address",
      "facts.deposit_policy",
      "facts.payment_methods",
    ]);
  });

  it("leaves out channels and opening hours for a personal assistant", () => {
    expect(asked(createProfile("personal_scheduling", "en"))).toEqual([
      ["identity", ["businessType", "businessName", "agentName", "goals"]],
      ["facts", ["facts.working_hours", "facts.priorities"]],
      ["essence", ["greeting", "difference", "personality", "formality"]],
      ["rules", ["rules", "unsure"]],
      ["interaction", ["replyLength", "emoji", "followUpQuestions"]],
    ]);
  });

  it("asks how the agent talks", () => {
    const ids = newAgentQuestionGroups(createProfile("beauty", "vi")).flatMap(
      (g) => g.questions.map((q) => q.id),
    );
    for (const id of [
      "greeting",
      "personality",
      "formality",
      "collect",
      "handoffWhen",
      "rules",
      "unsure",
      "replyLength",
      "addressStyle",
      "afterHours",
    ]) {
      expect(ids).toContain(id);
    }
  });
});

describe("required questions", () => {
  it("asks only for the agent name, every other question can be skipped", () => {
    const required = buildQuestionGroups(createProfile("ecommerce", "vi"))
      .flatMap((g) => g.questions)
      .filter((q) => q.required)
      .map((q) => q.id);
    expect(required).toEqual(["agentName"]);
  });
});
