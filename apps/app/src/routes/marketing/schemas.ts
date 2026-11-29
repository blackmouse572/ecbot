import { t } from "i18next";
import { z as zod } from "zod/v4";
import {
  AUDIENCE_FIELDS,
  AUDIENCE_LIST_OPERATORS,
  AUDIENCE_MATCHES,
  AUDIENCE_MAX_ROWS,
  AUDIENCE_MAX_DAYS,
  AUDIENCE_NUMBER_OPERATORS,
  AUDIENCE_OPERATORS,
  MARKETING_DRAFT_TONES,
  MARKETING_SEND_EXCLUDED_MAX,
  MARKETING_SEND_MODES,
  MARKETING_SEND_NAME_MAX,
  MARKETING_SEND_TEXT_MAX,
  MARKETING_SETTINGS_LIMITS,
} from "./constants";
import type { AudienceField, AudienceOperator } from "./types";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const marketingSendFormSchema = zod.object({
  offer: zod.string().trim().max(500),
  text: zod
    .string()
    .trim()
    .min(1, t("marketing.send.errors.text"))
    .max(MARKETING_SEND_TEXT_MAX),
  tone: zod.enum(MARKETING_DRAFT_TONES),
  mode: zod.enum(MARKETING_SEND_MODES),
  excludedCustomerIds: zod.array(zod.string()).max(
    MARKETING_SEND_EXCLUDED_MAX,
    t("marketing.send.customers.tooMany", {
      max: MARKETING_SEND_EXCLUDED_MAX,
    }),
  ),
});

export type MarketingSendFormData = zod.infer<typeof marketingSendFormSchema>;

export const marketingSendEditSchema = zod.object({
  name: zod
    .string()
    .trim()
    .min(1, t("marketing.sends.edit.errors.name"))
    .max(MARKETING_SEND_NAME_MAX),
  text: marketingSendFormSchema.shape.text,
});

export type MarketingSendEditData = zod.infer<typeof marketingSendEditSchema>;

// SAFETY: every entry comes from AUDIENCE_OPERATORS, typed as operators.
const OPERATORS = [
  ...new Set(Object.values(AUDIENCE_OPERATORS).flat()),
] as AudienceOperator[];

/** One "Khách khớp" row. Kênh rows come from the channel ticks. */
export const audienceConditionSchema = zod
  .object({
    // SAFETY: AUDIENCE_FIELDS plus CHANNEL is every field the API takes.
    field: zod.enum([...AUDIENCE_FIELDS, "CHANNEL"] as AudienceField[]),
    operator: zod.enum(OPERATORS),
    values: zod.array(zod.string()),
    number: zod.number().int().min(0).max(1_000_000_000_000).optional(),
  })
  .superRefine((condition, ctx) => {
    const { operator, values, number, field } = condition;

    if (AUDIENCE_LIST_OPERATORS.includes(operator) && values.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["values"],
        message: t("marketing.custom.errors.values"),
      });
    }

    if (AUDIENCE_NUMBER_OPERATORS.includes(operator) && number === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["number"],
        message: t("marketing.custom.errors.number"),
      });
    }

    if (field === "LAST_MESSAGE" && (number ?? 0) > AUDIENCE_MAX_DAYS) {
      ctx.addIssue({
        code: "custom",
        path: ["number"],
        message: t("marketing.custom.errors.days", { max: AUDIENCE_MAX_DAYS }),
      });
    }
  });

export type AudienceConditionFormData = zod.infer<
  typeof audienceConditionSchema
>;

/** Tạo tuỳ chỉnh: Gửi cho ai, Tin nhắn, Cách gửi. */
export const marketingCustomSendSchema = zod.object({
  match: zod.enum(AUDIENCE_MATCHES),
  // The Kênh row is added by the channel ticks, not by the shop, so only
  // the rows the shop sees count toward the floor and the cap.
  conditions: zod.array(audienceConditionSchema).superRefine((rows, ctx) => {
    const shown = rows.filter((row) => row.field !== "CHANNEL").length;

    if (shown === 0) {
      ctx.addIssue({
        code: "custom",
        message: t("marketing.custom.errors.conditions"),
      });
    }

    if (shown > AUDIENCE_MAX_ROWS) {
      ctx.addIssue({
        code: "custom",
        message: t("marketing.custom.errors.maxConditions", {
          max: AUDIENCE_MAX_ROWS,
        }),
      });
    }
  }),
  excludedCustomerIds: marketingSendFormSchema.shape.excludedCustomerIds,
  saveAudience: zod.boolean(),
  offer: marketingSendFormSchema.shape.offer,
  text: marketingSendFormSchema.shape.text,
  tone: marketingSendFormSchema.shape.tone,
  mode: marketingSendFormSchema.shape.mode,
  name: marketingSendEditSchema.shape.name,
});

export type MarketingCustomSendFormData = zod.infer<
  typeof marketingCustomSendSchema
>;

const count = (max: number) =>
  zod
    .number(t("marketing.settings.errors.number"))
    .int(t("marketing.settings.errors.number"))
    .min(1, t("marketing.settings.errors.number"))
    .max(max, t("marketing.settings.errors.max", { max }));

export const marketingSettingsFormSchema = zod
  .object({
    sendFrom: zod.string().regex(TIME),
    sendTo: zod.string().regex(TIME),
    maxPer30Days: count(MARKETING_SETTINGS_LIMITS.maxPer30Days),
    restAfter: count(MARKETING_SETTINGS_LIMITS.restAfter),
    restDays: count(MARKETING_SETTINGS_LIMITS.restDays),
    stopKeywords: zod
      .array(zod.string().trim().min(1).max(30))
      .max(MARKETING_SETTINGS_LIMITS.stopKeywords),
    stopReplyEnabled: zod.boolean(),
    stopReply: zod.string().trim().max(500),
  })
  // "HH:mm" sorts as text the way it sorts as time.
  .refine((data) => data.sendFrom < data.sendTo, {
    path: ["sendTo"],
    message: t("marketing.settings.errors.hours"),
  });

export type MarketingSettingsFormData = zod.infer<
  typeof marketingSettingsFormSchema
>;
