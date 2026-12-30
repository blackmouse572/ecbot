import {
  BUSINESS_TYPES,
  getBusinessType,
  type BusinessTypeId,
} from "./business-types";
import {
  ADDRESS_STYLE,
  AFTER_HOURS,
  CHANNELS,
  COLLECT,
  FACTS,
  FORMALITY,
  GOALS,
  HANDOFF_WHEN,
  PERSONAL_GOALS,
  PERSONALITY,
  PLACED_ORDERS,
  CLOSE_ORDERS,
  REPLY_LENGTH,
  RULES,
  UNSURE,
  type CollectId,
  type FactId,
  type GoalId,
} from "./libraries";
import { WEEKDAYS } from "./opening-hours";
import { PRESETS } from "./presets";
import {
  applyPreset,
  type AgentProfile,
  type CustomAddressStyle,
} from "./profile";

export type QuestionKind = "single" | "multi" | "text" | "boolean" | "hours";
export type QuestionPath =
  | { field: Exclude<keyof AgentProfile, "facts"> }
  | { field: "facts"; fact: FactId };
export type Question = {
  id: string;
  path: QuestionPath;
  kind: QuestionKind;
  titleKey: string;
  /** A short row label, e.g. "Loại hình" on a learned draft's table (L4). */
  labelKey: string;
  /** The friendly assistant "ask" shown on the left (wireframe delta section 2). */
  askKey: string;
  /** The lead-in shown before the answer on the right, e.g. "My business type is:". */
  leadKey: string;
  descriptionKey?: string;
  placeholderKey?: string;
  required: boolean;
  max?: number;
  multiline?: boolean;
  choices?: { value: string; labelKey: string }[];
};
export type GroupId =
  | "identity"
  | "essence"
  | "facts"
  | "moreFacts"
  | "process"
  | "rules"
  | "interaction"
  | "activate";
export type QuestionGroup = {
  id: GroupId;
  titleKey: string;
  questions: Question[];
};

// The first preset facts are the ones customers ask about most.
const KEY_FACT_COUNT = 2;

export const TEMPLATE_TYPES: BusinessTypeId[] = [
  "restaurant",
  "beauty",
  "ecommerce",
  "healthcare",
  "education",
  "personal_scheduling",
];

// Goals that end in an order or booking: the collect question then asks what
// a complete one needs (#287).
const ORDER_GOALS: readonly GoalId[] = [
  "take_orders",
  "book_appointments",
  "reservations",
];

const LIBRARIES = {
  types: BUSINESS_TYPES,
  goals: GOALS,
  rules: RULES,
  unsure: UNSURE,
  handoffWhen: HANDOFF_WHEN,
  placedOrders: PLACED_ORDERS,
  closeOrders: CLOSE_ORDERS,
  collect: COLLECT,
  personality: PERSONALITY,
  formality: FORMALITY,
  replyLength: REPLY_LENGTH,
  addressStyle: ADDRESS_STYLE,
  afterHours: AFTER_HOURS,
  channels: CHANNELS,
} as const;
type LibraryName = keyof typeof LIBRARIES;

const choicesOf = (lib: LibraryName, only?: readonly string[]) =>
  (LIBRARIES[lib] as readonly { id: string }[])
    .filter((x) => !only || only.includes(x.id))
    .map((x) => ({ value: x.id, labelKey: `agentBuilder.${lib}.${x.id}` }));

const q = (
  id: Exclude<keyof AgentProfile, "facts">,
  kind: QuestionKind,
  extra: Partial<Question> = {},
): Question => ({
  id,
  path: { field: id },
  kind,
  titleKey: `agentBuilder.questions.${id}.title`,
  labelKey: `agentBuilder.questions.${id}.label`,
  askKey: `agentBuilder.questions.${id}.ask`,
  leadKey: `agentBuilder.questions.${id}.lead`,
  required: false,
  ...extra,
});

/** What the workspace has switched on that changes what the builder asks. */
export type QuestionOptions = {
  /** Quản lý đơn hàng trong Ecbot; off leaves out who closes an order. */
  ordersEnabled?: boolean;
};

export function buildQuestionGroups(
  profile: AgentProfile,
  { ordersEnabled = true }: QuestionOptions = {},
): QuestionGroup[] {
  const type = getBusinessType(profile.businessType);
  const personal = type.personal;
  const goalIds = personal
    ? PERSONAL_GOALS
    : GOALS.map((g) => g.id).filter(
        (g) => !PERSONAL_GOALS.includes(g) || g === "capture_leads",
      );

  const identity: Question[] = [
    q("businessType", "single", {
      choices: choicesOf("types"),
    }),
    q("businessName", "text", {
      titleKey: personal
        ? "agentBuilder.questions.ownerName.title"
        : "agentBuilder.questions.businessName.title",
      labelKey: personal
        ? "agentBuilder.questions.ownerName.label"
        : "agentBuilder.questions.businessName.label",
      askKey: personal
        ? "agentBuilder.questions.ownerName.ask"
        : "agentBuilder.questions.businessName.ask",
      leadKey: personal
        ? "agentBuilder.questions.ownerName.lead"
        : "agentBuilder.questions.businessName.lead",
      placeholderKey: personal
        ? undefined
        : `agentBuilder.examples.${type.id}.businessName`,
    }),
    q("agentName", "text", {
      // The only answer an agent needs before it is created; everything else
      // the owner can skip and answer later from the agent page.
      required: true,
      placeholderKey: "agentBuilder.questions.agentName.placeholder",
    }),
    ...(personal
      ? []
      : [q("channels", "multi", { choices: choicesOf("channels") })]),
    q("goals", "multi", {
      descriptionKey: "agentBuilder.questions.goals.description",
      choices: choicesOf("goals", goalIds),
    }),
  ];

  const essence: Question[] = [
    // The app fills {{agentName}} / {{businessName}} with the answers so far.
    q("greeting", "text", {
      multiline: true,
      placeholderKey: personal
        ? "agentBuilder.questions.greeting.placeholderPersonal"
        : "agentBuilder.questions.greeting.placeholder",
    }),
    q("difference", "text", {
      multiline: true,
      placeholderKey: `agentBuilder.examples.${type.id}.difference`,
    }),
    q("personality", "multi", {
      max: 2,
      descriptionKey: "agentBuilder.questions.personality.description",
      choices: choicesOf("personality"),
    }),
    q("formality", "single", {
      choices: choicesOf("formality"),
    }),
  ];

  const factQuestions = PRESETS[profile.businessType].facts.map(
    (fact): Question => ({
      id: `facts.${fact}`,
      path: { field: "facts", fact },
      kind: "text",
      titleKey: `agentBuilder.facts.${fact}.title`,
      labelKey: `agentBuilder.facts.${fact}.label`,
      // Fact titles are already phrased as questions, so they double as the
      // ask; the lead-in is the one shared "Here's the answer:" key.
      askKey: `agentBuilder.facts.${fact}.title`,
      leadKey: "agentBuilder.ui.factLead",
      placeholderKey: `agentBuilder.facts.${fact}.placeholder`,
      required: false,
      multiline: true,
    }),
  );
  const facts = factQuestions.slice(0, KEY_FACT_COUNT);
  // Weekly hours (#289) stay out of the basics: the key facts already ask
  // for the hours in the owner's own words.
  const moreFacts: Question[] = [
    ...(personal ? [] : [q("openingHours", "hours")]),
    ...factQuestions.slice(KEY_FACT_COUNT),
  ];

  const process: Question[] = personal
    ? []
    : [
        q("collect", "multi", {
          choices: choicesOf("collect"),
          askKey: profile.goals.some((g) => ORDER_GOALS.includes(g))
            ? "agentBuilder.questions.collect.askOrder"
            : "agentBuilder.questions.collect.ask",
        }),
        q("handoffWhen", "multi", { choices: choicesOf("handoffWhen") }),
        // Only an agent that takes orders has an order tool to place them (#288).
        ...(profile.goals.includes("take_orders")
          ? [
              q("placedOrders", "single", {
                choices: choicesOf("placedOrders"),
              }),
              ...(ordersEnabled
                ? [
                    q("closeOrders", "single", {
                      choices: choicesOf("closeOrders"),
                    }),
                  ]
                : []),
            ]
          : []),
      ];

  const rules: Question[] = [
    q("rules", "multi", { choices: choicesOf("rules") }),
    q("unsure", "single", { choices: choicesOf("unsure") }),
  ];

  const interaction: Question[] = [
    q("replyLength", "single", {
      choices: choicesOf("replyLength"),
    }),
    q("emoji", "boolean"),
    ...(profile.primaryLanguage === "vi"
      ? [
          q("addressStyle", "single", {
            choices: choicesOf("addressStyle"),
          }),
        ]
      : []),
    q("followUpQuestions", "boolean"),
    ...(personal
      ? []
      : [
          q("afterHours", "single", {
            choices: choicesOf("afterHours"),
          }),
        ]),
  ];

  const groups: QuestionGroup[] = [
    {
      id: "identity",
      titleKey: "agentBuilder.groups.identity",
      questions: identity,
    },
    { id: "facts", titleKey: "agentBuilder.groups.facts", questions: facts },
    {
      id: "essence",
      titleKey: "agentBuilder.groups.essence",
      questions: essence,
    },
    {
      id: "moreFacts",
      titleKey: "agentBuilder.groups.moreFacts",
      questions: moreFacts,
    },
    {
      id: "process",
      titleKey: "agentBuilder.groups.process",
      questions: process,
    },
    { id: "rules", titleKey: "agentBuilder.groups.rules", questions: rules },
    {
      id: "interaction",
      titleKey: "agentBuilder.groups.interaction",
      questions: interaction,
    },
  ];
  return groups.filter((g) => g.questions.length > 0);
}

/**
 * What the builder asks a new agent: every question the full set asks, with
 * the channel turn moved last so the owner can activate the agent right after
 * it. The short set (agent v2) left out how the agent talks, which made new
 * agents reply badly, so it is gone.
 */
export function newAgentQuestionGroups(
  profile: AgentProfile,
  options: QuestionOptions = {},
): QuestionGroup[] {
  const all = buildQuestionGroups(profile, options);
  // Structured hours are the source of truth (#289): the picker takes the
  // place of the free-text hours fact, so the hours are asked once. Folding
  // moreFacts into facts keeps the merged list in its original order.
  const facts = [
    ...(all.find((g) => g.id === "facts")?.questions ?? []),
    ...(all.find((g) => g.id === "moreFacts")?.questions ?? []),
  ];
  const picker = facts.find((x) => x.kind === "hours");
  const factsAsked =
    picker && facts.some((x) => x.id === "facts.opening_hours")
      ? facts
          .filter((x) => x !== picker)
          .map((x) => (x.id === "facts.opening_hours" ? picker : x))
      : facts;

  const groups: QuestionGroup[] = [];
  for (const group of all) {
    if (group.id === "moreFacts") continue;
    groups.push({
      ...group,
      questions: (group.id === "facts" ? factsAsked : group.questions).filter(
        (x) => x.id !== "channels",
      ),
    });
  }
  const channels = all
    .flatMap((g) => g.questions)
    .filter((x) => x.id === "channels");
  if (channels.length) {
    groups.push({
      id: "activate",
      titleKey: "agentBuilder.groups.activate",
      questions: channels,
    });
  }
  return groups.filter((g) => g.questions.length > 0);
}

const COLLECT_IDS = new Set<string>(COLLECT.map((c) => c.id));

/** The collect answer is one list: fixed ids first, then the owner's own labels. */
export function readAnswer(profile: AgentProfile, path: QuestionPath): unknown {
  if (path.field === "facts") return profile.facts[path.fact] ?? "";
  if (path.field === "collect")
    return [...profile.collect, ...(profile.customCollect ?? [])];
  // A custom address style answers with its two words instead of an id (#157).
  if (path.field === "addressStyle" && profile.addressStyle === "custom")
    return profile.customAddressStyle;
  return profile[path.field];
}

export function writeAnswer(
  profile: AgentProfile,
  path: QuestionPath,
  value: unknown,
): AgentProfile {
  if (path.field === "facts")
    return {
      ...profile,
      facts: { ...profile.facts, [path.fact]: String(value ?? "") },
    };
  if (path.field === "businessType")
    return applyPreset(profile, value as BusinessTypeId);
  if (path.field === "collect") {
    const values = value as string[];
    return {
      ...profile,
      collect: values.filter((v) => COLLECT_IDS.has(v)) as CollectId[],
      customCollect: values.filter((v) => !COLLECT_IDS.has(v)),
    };
  }
  if (path.field === "addressStyle") {
    const { customAddressStyle: _, ...rest } = profile;
    return typeof value === "object" && value
      ? {
          ...rest,
          addressStyle: "custom",
          customAddressStyle: value as CustomAddressStyle,
        }
      : { ...rest, addressStyle: value as AgentProfile["addressStyle"] };
  }
  return { ...profile, [path.field]: value } as AgentProfile;
}

export function allTranslationKeys(): string[] {
  const questionIds = [
    "businessType",
    "businessName",
    "ownerName",
    "agentName",
    "channels",
    "goals",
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
    "openingHours",
    "placedOrders",
    "closeOrders",
  ];
  const withExtras: Record<string, string[]> = {
    agentName: ["placeholder"],
    goals: ["description"],
    collect: ["askOrder"],
    greeting: ["placeholder", "placeholderPersonal"],
    personality: ["description"],
  };
  const keys = questionIds.flatMap((id) => [
    `agentBuilder.questions.${id}.title`,
    `agentBuilder.questions.${id}.ask`,
    `agentBuilder.questions.${id}.lead`,
    `agentBuilder.questions.${id}.label`,
    ...(withExtras[id] ?? []).map((s) => `agentBuilder.questions.${id}.${s}`),
  ]);
  for (const [lib, entries] of Object.entries(LIBRARIES)) {
    for (const e of entries) keys.push(`agentBuilder.${lib}.${e.id}`);
  }
  keys.push("agentBuilder.examples.ownerName");
  for (const d of WEEKDAYS)
    keys.push(`agentBuilder.weekdays.${d}`, `agentBuilder.weekdaysShort.${d}`);
  for (const t of BUSINESS_TYPES) {
    keys.push(`agentBuilder.examples.${t.id}.difference`);
    if (!t.personal) keys.push(`agentBuilder.examples.${t.id}.businessName`);
  }
  for (const f of FACTS)
    keys.push(
      `agentBuilder.facts.${f.id}.title`,
      `agentBuilder.facts.${f.id}.placeholder`,
      `agentBuilder.facts.${f.id}.label`,
    );
  for (const g of [
    "identity",
    "essence",
    "facts",
    "moreFacts",
    "process",
    "rules",
    "interaction",
    "activate",
  ])
    keys.push(`agentBuilder.groups.${g}`);
  return keys;
}
