import { z } from "zod";
import {
  BUSINESS_TYPE_IDS,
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
  PERSONALITY,
  PLACED_ORDERS,
  CLOSE_ORDERS,
  REPLY_LENGTH,
  RULES,
  UNSURE,
  idsOf,
  type FactId,
} from "./libraries";
import { openingHoursSchema } from "./opening-hours";
import { PRESETS } from "./presets";

export const PROFILE_LIMITS = {
  shortText: 120,
  longText: 1000,
  customCollect: { count: 10, length: 60 },
  customAddressStyle: { length: 30 },
} as const;

const shortText = z.string().trim().max(PROFILE_LIMITS.shortText);
const longText = z.string().trim().max(PROFILE_LIMITS.longText);
const addressWord = z
  .string()
  .trim()
  .min(1)
  .max(PROFILE_LIMITS.customAddressStyle.length);

export const agentProfileSchema = z
  .object({
    version: z.literal(1),
    businessType: z.enum(BUSINESS_TYPE_IDS),
    businessName: shortText,
    agentName: shortText,
    channels: z.array(z.enum(idsOf(CHANNELS))),
    goals: z.array(z.enum(idsOf(GOALS))),
    greeting: longText,
    difference: longText,
    personality: z.array(z.enum(idsOf(PERSONALITY))).max(2),
    formality: z.enum(idsOf(FORMALITY)),
    facts: z.partialRecord(z.enum(idsOf(FACTS)), longText),
    collect: z.array(z.enum(idsOf(COLLECT))),
    // Business-specific details to collect, in the owner's words (#287).
    customCollect: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(PROFILE_LIMITS.customCollect.length)
          .refine(
            (label) => !idsOf(COLLECT).includes(label as never),
            "use collect for a fixed field",
          ),
      )
      .max(PROFILE_LIMITS.customCollect.count)
      .optional(),
    handoffWhen: z.array(z.enum(idsOf(HANDOFF_WHEN))),
    // After the order tool places an order (#288); absent on older profiles.
    placedOrders: z.enum(idsOf(PLACED_ORDERS)).optional(),
    // An order no tool places ("Khi khách chốt đơn"); absent = handoff.
    closeOrders: z.enum(idsOf(CLOSE_ORDERS)).optional(),
    rules: z.array(z.enum(idsOf(RULES))),
    unsure: z.enum(idsOf(UNSURE)),
    replyLength: z.enum(idsOf(REPLY_LENGTH)),
    emoji: z.boolean(),
    addressStyle: z.enum([...idsOf(ADDRESS_STYLE), "custom"]).nullable(),
    // The owner's own pair for addressStyle "custom", e.g. Shop / ba mẹ (#157).
    customAddressStyle: z
      .object({ self: addressWord, customer: addressWord })
      .strict()
      .optional(),
    followUpQuestions: z.boolean(),
    afterHours: z.enum(idsOf(AFTER_HOURS)),
    // Absent until the owner fills in the week (#289).
    openingHours: openingHoursSchema.optional(),
    primaryLanguage: z.string().min(2).max(8),
    // Question ids the owner answered or skipped in the builder; the rest
    // show as "Còn n câu chưa trả lời". Absent on agents made before it.
    answered: z.array(z.string().max(64)).max(100).optional(),
  })
  .strict()
  .refine((p) => p.addressStyle !== "custom" || !!p.customAddressStyle, {
    message: "a custom address style needs its words",
    path: ["customAddressStyle"],
  })
  .refine(
    // Personal assistants have no opening hours: the prompt and apps/ai's
    // per-turn status would disagree on them (#289).
    (p) => !p.openingHours || !getBusinessType(p.businessType).personal,
    {
      message: "personal assistants have no opening hours",
      path: ["openingHours"],
    },
  );

export type AgentProfile = z.infer<typeof agentProfileSchema>;
export type CustomAddressStyle = NonNullable<
  AgentProfile["customAddressStyle"]
>;

export function createProfile(
  type: BusinessTypeId,
  primaryLanguage: string,
): AgentProfile {
  const personal = getBusinessType(type).personal;
  const preset = PRESETS[type];
  return {
    version: 1,
    businessType: type,
    businessName: "",
    agentName: "",
    channels: personal ? [] : ["messenger"],
    goals: [...preset.goals],
    greeting: "",
    difference: "",
    personality: ["warm"],
    formality: "balanced",
    facts: {},
    collect: [...preset.collect],
    handoffWhen: personal ? [] : ["asks_for_human", "upset"],
    ...(personal ? {} : { placedOrders: "notify" as const }),
    rules: [...preset.rules],
    unsure: personal ? "say_unknown" : "handoff",
    replyLength: "short",
    emoji: !personal,
    addressStyle: primaryLanguage === "vi" ? "em_anhchi" : null,
    followUpQuestions: !personal,
    afterHours: "share_hours",
    primaryLanguage,
  };
}

export function applyPreset(
  profile: AgentProfile,
  type: BusinessTypeId,
): AgentProfile {
  const fresh = createProfile(type, profile.primaryLanguage);
  const personal = getBusinessType(type).personal;
  const allowed = new Set<FactId>(PRESETS[type].facts);
  const facts = Object.fromEntries(
    Object.entries(profile.facts).filter(([id]) => allowed.has(id as FactId)),
  ) as AgentProfile["facts"];
  return {
    ...fresh,
    // Channels are a connection setting, not a property of the type. Personal
    // assistants do not have channels at all.
    channels: personal ? [] : profile.channels,
    businessName: profile.businessName,
    agentName: profile.agentName,
    greeting: profile.greeting,
    difference: profile.difference,
    personality: profile.personality,
    formality: profile.formality,
    replyLength: profile.replyLength,
    emoji: profile.emoji,
    addressStyle: profile.addressStyle,
    ...(profile.customAddressStyle
      ? { customAddressStyle: profile.customAddressStyle }
      : {}),
    facts,
    ...(profile.openingHours && !getBusinessType(type).personal
      ? { openingHours: profile.openingHours }
      : {}),
  };
}
