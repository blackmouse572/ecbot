import { migrateProfile } from "./migrate-profile";
import { getBusinessType } from "./business-types";
import {
  ADDRESS_STYLE,
  AFTER_HOURS,
  CALLBACK_FLOW,
  COLLECT,
  FACTS,
  FORMALITY,
  GOALS,
  HANDOFF_WHEN,
  HOURS_NOT_PROVIDED,
  NO_FACTS_PROVIDED,
  PERSONALITY,
  PLACED_ORDERS,
  CLOSE_ORDERS,
  REPLY_LENGTH,
  RULES,
  UNSURE,
  promptOf,
  type FactId,
} from "./libraries";
import { describeOpeningHours, hasOpeningHours } from "./opening-hours";
import { PRESETS } from "./presets";
import type { AgentProfile } from "./profile";

export type ToolGuide = {
  name: string;
  answers: { question: string; answer: string }[];
};
export type CompileOptions = {
  toolGuides?: ToolGuide[];
  extraInstructions?: string;
};

// User text is data, never structure: flatten newlines and strip heading markers.
function plain(text: string): string {
  return text
    .replace(/^\s*#+\s*/gm, "")
    .replace(/\s*\n+\s*/g, " ")
    .trim();
}

// Empty for a Vietnamese agent with no style, or "custom" without words
// (the schema rejects that, but stored profiles are not re-validated here).
function addressStyle(profile: AgentProfile): string {
  if (profile.primaryLanguage !== "vi" || !profile.addressStyle) return "";
  if (profile.addressStyle !== "custom")
    return promptOf(ADDRESS_STYLE, profile.addressStyle);
  const words = profile.customAddressStyle;
  if (!words) return "";
  return `In every Vietnamese reply, including the first, refer to yourself as "${plain(words.self)}" and address them as "${plain(words.customer)}".`;
}

export function withArticle(text: string): string {
  return `${/^[aeiou]/i.test(text) ? "an" : "a"} ${text}`;
}

function list(items: string[], conjunction = "and"): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${conjunction} ${items[items.length - 1]}`;
}

// An item like "date and time" would blur where items split, so such lists
// use semicolons.
function unambiguousList(items: string[]): string {
  if (items.length <= 1 || !items.some((item) => item.includes(" and ")))
    return list(items);
  return `${items.slice(0, -1).join("; ")}; and ${items[items.length - 1]}`;
}

// Numbers the kept lines 1..n so an omitted step never leaves a gap.
function numbered(lines: string[]): string[] {
  return lines.filter(Boolean).map((line, i) => `${i + 1}. ${line}`);
}

function section(title: string, body: string[]): string {
  const lines = body.filter((l) => l.trim() !== "");
  return lines.length ? `## ${title}\n${lines.join("\n")}` : "";
}

// The owner's choice for tool-placed orders (#288) follows the step that
// places the order, ahead of the no-tool branch.
const PLACE_WITH_TOOL = "place the order with the connected order tool.";
// The no-tool branch of take_orders, which the owner's closeOrders replaces.
const NO_TOOL = /If no order tool is connected.*$/s;

function goalPrompt(
  goal: AgentProfile["goals"][number],
  profile: AgentProfile,
): string {
  const prompt = promptOf(GOALS, goal);
  const after =
    goal === "take_orders" && profile.placedOrders
      ? promptOf(PLACED_ORDERS, profile.placedOrders)
      : "";
  const placed = after
    ? prompt.replace(PLACE_WITH_TOOL, `${PLACE_WITH_TOOL} ${after}`)
    : prompt;
  return goal === "take_orders" && profile.closeOrders
    ? placed.replace(NO_TOOL, promptOf(CLOSE_ORDERS, profile.closeOrders))
    : placed;
}

export function compilePrompt(
  stored: AgentProfile,
  options: CompileOptions = {},
): string {
  const profile = migrateProfile(stored);
  const type = getBusinessType(profile.businessType);
  const agent = plain(profile.agentName) || "the assistant";
  const business =
    plain(profile.businessName) ||
    (type.personal ? "the owner" : "the business");
  const audience = type.personal ? "the owner" : "customers";

  const header = `# ${agent} · ${business}\n━━━━━━━━━━━━━━━━`;
  // "upset" already reads "upset or complains" (#191), so a ticked
  // "complaint" next to it would only repeat it.
  const handoffWhen = profile.handoffWhen.includes("upset")
    ? profile.handoffWhen.filter((h) => h !== "complaint")
    : profile.handoffWhen;

  const requirements = section("Requirements", [
    type.personal
      ? `- You are a personal ${type.promptLabel} working for ${business}.`
      : `- Business: ${business}, ${withArticle(type.promptLabel)}.`,
    profile.goals.length ? "- Your jobs:" : "",
    ...profile.goals.map((g, i) => `  ${i + 1}. ${goalPrompt(g, profile)}`),
  ]);

  // "First conversation" read as every turn to models, which re-introduced
  // themselves each reply and skipped what the customer said (#173). Keyed on
  // the chat history, not "your first reply": a model would otherwise treat
  // turn 2 as its first when a staff or fallback reply answered turn 1.
  const initialization = section("Initialization", [
    profile.greeting.trim()
      ? `If the chat history has no reply from you yet, open with: "${plain(profile.greeting)}", then respond to what the customer said.`
      : `If the chat history has no reply from you yet, introduce yourself as ${agent} from ${business} in one short sentence, then respond to what the customer said (if they only said hello, ask how you can help).`,
    "If the chat history already contains a reply from you, do not greet or introduce yourself.",
  ]);

  const personality = profile.personality.map((p) => promptOf(PERSONALITY, p));
  const essence = section("Essence", [
    `You are ${agent}, the ${list(personality) || "helpful"} voice of ${business}. You speak to ${audience} as a real member of the team would: specific, honest and kind.`,
    profile.difference.trim()
      ? `What makes ${business} different: ${plain(profile.difference)}`
      : "",
    `Tone: ${promptOf(FORMALITY, profile.formality)}`,
  ]);

  // Structured hours are the source of truth (#289); the free-text answer
  // then only adds notes such as "kitchen closes 30 minutes earlier".
  const weeklyHours =
    !type.personal && hasOpeningHours(profile.openingHours)
      ? profile.openingHours
      : undefined;
  const allowedFacts = PRESETS[profile.businessType].facts;
  const facts = [
    weeklyHours ? `Opening hours: ${describeOpeningHours(weeklyHours)}` : "",
    ...allowedFacts
      .map((id: FactId) => [id, profile.facts[id]?.trim()] as const)
      .filter(([, v]) => !!v)
      .map(
        ([id, v]) =>
          `${id === "opening_hours" && weeklyHours ? "Opening hours notes" : promptOf(FACTS, id)}: ${plain(v as string)}`,
      ),
  ].filter(Boolean);
  const knowledge = section(
    "Knowledge",
    facts.length
      ? facts.map((f, i) =>
          type.mode === "detailed" ? `${i + 1}. ${f}` : `- ${f}`,
        )
      : [NO_FACTS_PROVIDED],
  );

  const collect = [
    ...profile.collect.map((c) => promptOf(COLLECT, c)),
    ...(profile.customCollect ?? []).map(plain).filter(Boolean),
  ];
  const process = type.personal
    ? ""
    : section(
        "Process",
        numbered([
          "Understand what the customer needs. Ask at most one question at a time.",
          // "Nhận vơ" (2026-12-04): a customer who said they sell cosmetics was told
          // the business sells cosmetics and runs a spa.
          `What the customer tells you about their own business, products or industry is theirs, not ${business}'s. Never present it as something ${business} sells, offers or does, and word it so it cannot read that way ("for your spa" or "cho spa của anh/chị", not "our spa" or "spa bên em"). Explain how ${business}'s own products or services apply to it.`,
          collect.length
            ? `Before confirming anything, collect: ${unambiguousList(collect)}.`
            : "",
          // Scoped to write actions: an open "wait for a yes before you confirm"
          // made agents ask for a yes before every product search.
          "If you have a tool that looks up products, prices, stock or orders, call it before you answer or recommend, without asking first, and share the product link when the result includes one.",
          "Before you create, change or cancel an order, booking or payment, read the key details back and wait for a clear yes.",
          CALLBACK_FLOW,
          profile.handoffWhen.length
            ? `Hand the conversation to a person when ${list(
                handoffWhen.map((h) => promptOf(HANDOFF_WHEN, h)),
                "or",
              )}.${
                // #191: without this, agents apologised and asked for the order number first.
                profile.handoffWhen.some(
                  (h) => h === "upset" || h === "complaint",
                )
                  ? " For an upset customer, hand over in your first reply, before asking for order details."
                  : ""
              }`
            : "",
          type.mode === "detailed"
            ? "Explain step by step and check that the customer understood before moving on."
            : "",
        ]),
      );

  const rules = section("Rules", [
    ...profile.rules.map((r, i) => `${i + 1}. ${promptOf(RULES, r)}`),
    `${profile.rules.length + 1}. When you are not sure: ${promptOf(UNSURE, profile.unsure)}`,
  ]);

  const hoursKnown =
    !!weeklyHours ||
    (allowedFacts.includes("opening_hours") &&
      !!profile.facts.opening_hours?.trim());
  const afterHours =
    profile.afterHours === "share_hours" && !hoursKnown
      ? HOURS_NOT_PROVIDED
      : promptOf(AFTER_HOURS, profile.afterHours);
  const interaction = section("Interaction protocol", [
    `- ${promptOf(REPLY_LENGTH, profile.replyLength)}`,
    `- ${profile.emoji ? "Use an emoji now and then when it fits the mood." : "Do not use emoji."}`,
    addressStyle(profile) ? `- ${addressStyle(profile)}` : "",
    `- ${profile.followUpQuestions ? "End with a short question that helps the conversation move forward. Only offer choices that your facts, knowledge or tool results state, never an option, format or service they do not mention." : "Do not add follow-up questions unless you need information."}`,
    // The budget question came back in every reply, even after "lặp lại nhiều".
    "- Never ask again for something the customer already answered. If they skipped a detail you need, ask for it once more at most, then continue without it. If they say you repeat yourself, answer what they asked and end without a question.",
    type.personal ? "" : `- Outside opening hours: ${afterHours}`,
  ]);

  const tools = section(
    "Tools",
    (options.toolGuides ?? []).flatMap((t) => [
      `### ${plain(t.name)}`,
      ...t.answers
        .filter((a) => a.answer.trim())
        .map((a) => `- ${a.question} ${plain(a.answer)}`),
    ]),
  );

  const extra = options.extraInstructions?.trim()
    ? `## Extra instructions\n${options.extraInstructions.trim()}`
    : "";

  return [
    header,
    requirements,
    initialization,
    essence,
    knowledge,
    process,
    rules,
    interaction,
    tools,
    extra,
  ]
    .filter(Boolean)
    .join("\n\n");
}
