import { t } from "i18next";
import { z as zod } from "zod/v4";
import {
  AUDIENCE_CARD_FIELDS,
  AUDIENCE_FIELDS,
  AUDIENCE_LIST_OPERATORS,
  AUDIENCE_MATCHES,
  AUDIENCE_MAX_ROWS,
  AUDIENCE_MAX_DAYS,
  AUDIENCE_NUMBER_OPERATORS,
  AUDIENCE_OPERATORS,
  MARKETING_BUTTON_LABEL_MAX,
  MARKETING_BUTTONS_MAX,
  MARKETING_DRAFT_TONES,
  MARKETING_FOLLOW_UPS_MAX,
  MARKETING_POST_MAX_ACCOUNTS,
  MARKETING_POST_MAX_TEXT,
  MARKETING_POST_SUGGEST_MAX_PER_WEEK,
  MARKETING_POST_SUGGEST_SOURCES,
  MARKETING_PROFILE_FORMALITY,
  MARKETING_PROFILE_LIMITS as PL,
  MARKETING_PROFILE_PERSONALITY,
  MARKETING_SEND_EXCLUDED_MAX,
  MARKETING_SEND_MODES,
  MARKETING_SEND_NAME_MAX,
  MARKETING_SEND_TEXT_MAX,
  MARKETING_SETTINGS_LIMITS,
  MARKETING_STEPS_MAX,
} from "./constants";
import { stepsError, type StepFormData } from "./marketing-send-custom/steps";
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
  // After Bỏ chọn tất cả, who the shop ticked again; null while all are in.
  onlyCustomerIds: zod
    .array(zod.string())
    .min(1, t("marketing.send.customers.noneTicked"))
    .max(
      MARKETING_SEND_EXCLUDED_MAX,
      t("marketing.send.customers.tooManyTicked", {
        max: MARKETING_SEND_EXCLUDED_MAX,
      }),
    )
    .nullable(),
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

/** One "Khách khớp" row. Kênh and trang rows come from the card's ticks. */
export const audienceConditionSchema = zod
  .object({
    // SAFETY: AUDIENCE_FIELDS plus the card's fields is every field the API takes.
    field: zod.enum([
      ...AUDIENCE_FIELDS,
      ...AUDIENCE_CARD_FIELDS,
    ] as AudienceField[]),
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

    if (
      field === "LAST_MESSAGE" &&
      number !== undefined &&
      (number < 1 || number > AUDIENCE_MAX_DAYS)
    ) {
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

const HTTP_URL = /^https?:\/\/\S+\.\S+$/;

/** A button under a message: Gửi tin tiếp (a reply) or Mở link. */
export const marketingButtonSchema = zod
  .object({
    label: zod
      .string()
      .trim()
      .min(1, t("marketing.custom.errors.buttonLabel"))
      .max(MARKETING_BUTTON_LABEL_MAX),
    kind: zod.enum(["REPLY", "URL"]),
    value: zod
      .string()
      .trim()
      .min(1, t("marketing.custom.errors.buttonValue"))
      .max(MARKETING_SEND_TEXT_MAX),
  })
  .superRefine((button, ctx) => {
    if (button.kind === "URL" && !HTTP_URL.test(button.value)) {
      ctx.addIssue({
        code: "custom",
        path: ["value"],
        message: t("marketing.custom.errors.buttonUrl"),
      });
    }
  });

export type MarketingButtonFormData = zod.infer<typeof marketingButtonSchema>;

/** Tin 1, Tin 2 and on: the text and its buttons. */
const marketingMessageSchema = zod.object({
  text: marketingSendFormSchema.shape.text,
  buttons: zod.array(marketingButtonSchema).max(MARKETING_BUTTONS_MAX),
});

/** Tạo tuỳ chỉnh: Gửi cho ai, Tin nhắn, Cách gửi. */
export const marketingCustomSendSchema = zod.object({
  match: zod.enum(AUDIENCE_MATCHES),
  // The card's rows come from its ticks, not from the shop, so only the
  // rows the shop sees count toward the floor and the cap.
  conditions: zod.array(audienceConditionSchema).superRefine((rows, ctx) => {
    const shown = rows.filter(
      (row) => !AUDIENCE_CARD_FIELDS.includes(row.field),
    ).length;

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
  onlyCustomerIds: marketingSendFormSchema.shape.onlyCustomerIds,
  saveAudience: zod.boolean(),
  offer: marketingSendFormSchema.shape.offer,
  messages: zod
    .array(marketingMessageSchema)
    .min(1)
    .max(MARKETING_FOLLOW_UPS_MAX + 1),
  tone: marketingSendFormSchema.shape.tone,
  mode: marketingSendFormSchema.shape.mode,
  steps: zod.array(zod.custom<StepFormData>()).superRefine((steps, ctx) => {
    const error = stepsError(steps);

    if (error) {
      ctx.addIssue({
        code: "custom",
        message: t(`marketing.custom.flow.errors.${error}`, {
          max: MARKETING_STEPS_MAX,
        }),
      });
    }
  }),
  stopOnOrder: zod.boolean(),
  stopOnReply: zod.boolean(),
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

/** Soạn bài. The per-channel checks (Instagram needs a photo, Threads 500
 *  characters) are shown in the preview, from the chosen accounts. */
export const marketingPostFormSchema = zod.object({
  text: zod
    .string()
    .trim()
    .min(1, t("marketing.compose.errors.text"))
    .max(MARKETING_POST_MAX_TEXT),
  imageUrls: zod.array(zod.string()),
  variants: zod.record(zod.string(), zod.string()),
  accountIds: zod.array(zod.string()).max(MARKETING_POST_MAX_ACCOUNTS),
  when: zod.enum(["now", "later"]),
  /** datetime-local, the shop's own clock. */
  publishAt: zod.string(),
});

export type MarketingPostFormData = zod.infer<typeof marketingPostFormSchema>;

/** Cài đặt gợi ý. More posts than ticked days would only write fewer. */
export const marketingPostSuggestSchema = zod
  .object({
    enabled: zod.boolean(),
    perWeek: zod
      .number(t("marketing.suggestSettings.errors.perWeek"))
      .int()
      .min(1, t("marketing.suggestSettings.errors.perWeek"))
      .max(MARKETING_POST_SUGGEST_MAX_PER_WEEK),
    time: zod.string().regex(TIME),
    days: zod
      .array(zod.number().int().min(1).max(7))
      .min(1, t("marketing.suggestSettings.errors.days")),
    accountIds: zod.array(zod.string()).max(MARKETING_POST_MAX_ACCOUNTS),
    sources: zod.array(zod.enum(MARKETING_POST_SUGGEST_SOURCES)),
  })
  .refine((data) => data.perWeek <= data.days.length, {
    path: ["perWeek"],
    message: t("marketing.suggestSettings.errors.perWeekDays"),
  })
  .refine((data) => !data.enabled || data.accountIds.length > 0, {
    path: ["accountIds"],
    message: t("marketing.suggestSettings.errors.accounts"),
  });

export type MarketingPostSuggestFormData = zod.infer<
  typeof marketingPostSuggestSchema
>;

const SOURCE = zod.enum(["USER", "DATA", "AI"]);
const optionalText = (max: number) => zod.string().trim().max(max);

/** Thông điệp chính: up to 3 lines, empty rows dropped on save. */
export const profileMessagesSchema = zod.object({
  messages: zod
    .array(zod.object({ text: optionalText(PL.line), source: SOURCE }))
    .max(PL.messages),
});
export type ProfileMessagesFormData = zod.infer<typeof profileMessagesSchema>;

/** Trụ cột nội dung: shares that add up to 100%. */
export const profilePillarsSchema = zod
  .object({
    pillars: zod
      .array(
        zod.object({
          name: zod
            .string()
            .trim()
            .min(1, { error: () => t("marketing.profile.pillars.errors.name") })
            .max(PL.name),
          target: zod.number().int().min(0).max(100),
          source: SOURCE,
        }),
      )
      .max(PL.pillars),
  })
  .refine(
    (data) =>
      !data.pillars.length ||
      data.pillars.reduce((sum, p) => sum + p.target, 0) === 100,
    {
      path: ["pillars"],
      // Read when the check fails, in the language the shop has now.
      error: () => t("marketing.profile.pillars.errors.total"),
    },
  );
export type ProfilePillarsFormData = zod.infer<typeof profilePillarsSchema>;

/** Giọng thương hiệu: Cách nói, Từ ngữ, Đúng giọng và sai giọng. */
export const profileVoiceSchema = zod.object({
  addressSelf: optionalText(PL.word),
  addressCustomer: optionalText(PL.word),
  formality: zod.enum(MARKETING_PROFILE_FORMALITY),
  personality: zod
    .array(zod.enum(MARKETING_PROFILE_PERSONALITY))
    .max(PL.personality, {
      error: () => t("marketing.profile.voice.errors.personality"),
    }),
  emoji: zod.boolean(),
  use: zod.array(zod.string().trim().max(PL.word)).max(PL.words),
  avoid: zod.array(zod.string().trim().max(PL.word)).max(PL.words),
  right: optionalText(PL.sentence),
  wrong: optionalText(PL.sentence),
});
export type ProfileVoiceFormData = zod.infer<typeof profileVoiceSchema>;

/** Bài mẫu: up to 3 posts the shop likes the sound of. */
export const profileSamplesSchema = zod.object({
  samples: zod
    .array(zod.object({ text: optionalText(PL.sample) }))
    .max(PL.samples),
});
export type ProfileSamplesFormData = zod.infer<typeof profileSamplesSchema>;

/** Thông tin cố định, written exactly as the shop gives it. */
export const profileFactsSchema = zod.object({
  hotline: optionalText(PL.name),
  link: optionalText(PL.url),
  address: optionalText(PL.line),
  // As long as the old Cài đặt gợi ý text it replaces.
  neverMention: optionalText(PL.sentence),
});
export type ProfileFactsFormData = zod.infer<typeof profileFactsSchema>;

/** One competitor: its page, what it says, and what the shop takes from it. */
export const profileCompetitorSchema = zod.object({
  name: zod
    .string()
    .trim()
    .min(1, { error: () => t("marketing.profile.competitor.errors.name") })
    .max(PL.name),
  url: optionalText(PL.url),
  promise: optionalText(PL.line),
  audience: optionalText(PL.line),
  price: optionalText(PL.line),
  delivery: optionalText(PL.line),
  gaps: zod
    .array(
      zod.object({
        label: zod.enum(["WIN", "LEARN", "SKIP"]),
        text: optionalText(PL.line),
      }),
    )
    .max(PL.gaps),
});
export type ProfileCompetitorFormData = zod.infer<
  typeof profileCompetitorSchema
>;

/** Dịp của shop: yearly dates, or one-offs with a year. */
export const profileDatesSchema = zod.object({
  dates: zod
    .array(
      zod.object({
        // A row left without a name is dropped on save.
        name: zod.string().trim().max(PL.name),
        // yyyy-MM-dd from the date input.
        date: zod.string().regex(/^\d{4}-\d{2}-\d{2}$/, {
          error: () => t("marketing.profile.dates.errors.date"),
        }),
        yearly: zod.boolean(),
      }),
    )
    .max(PL.shopDates),
});
export type ProfileDatesFormData = zod.infer<typeof profileDatesSchema>;

/** "lumi.vn" reads as "https://lumi.vn"; blank or any other scheme stays. */
const withScheme = (value: string) => {
  const url = value.trim();
  return !url || /^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `https://${url}`;
};

const isUrl = (value: string) => {
  try {
    const { protocol, hostname } = new URL(value);
    return /^https?:$/.test(protocol) && hostname.includes(".");
  } catch {
    return false;
  }
};

/** AI soạn hồ sơ: the shop's page and up to five competitors' pages. */
export const profileDraftSchema = zod.object({
  website: zod
    .string()
    .max(PL.url)
    .transform(withScheme)
    .refine((v) => !v || isUrl(v), {
      error: () => t("marketing.profile.draft.errors.url"),
    }),
  competitors: zod
    .array(zod.string().transform(withScheme))
    .max(PL.competitors, {
      error: () =>
        t("marketing.profile.draft.errors.competitors", {
          count: PL.competitors,
        }),
    })
    .refine((list) => list.every(isUrl), {
      error: () => t("marketing.profile.draft.errors.url"),
    }),
});
export type ProfileDraftFormInput = zod.input<typeof profileDraftSchema>;
export type ProfileDraftFormData = zod.output<typeof profileDraftSchema>;
