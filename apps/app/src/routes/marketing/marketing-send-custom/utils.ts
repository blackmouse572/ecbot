import type {
  MarketingAudiencePreviewRequestDto,
  MarketingSendCreateRequestDto,
} from "@/hooks/api/marketing-sends";
import {
  AUDIENCE_CARD_FIELDS,
  AUDIENCE_LIST_OPERATORS,
  AUDIENCE_NUMBER_OPERATORS,
  AUDIENCE_OPERATORS,
} from "../constants";
import {
  audienceConditionSchema,
  type AudienceConditionFormData,
  type MarketingButtonFormData,
  type MarketingCustomSendFormData,
} from "../schemas";
import type { AudienceCondition, AudienceMatch, CustomerPick } from "../types";

const isList = (c: AudienceConditionFormData) =>
  AUDIENCE_LIST_OPERATORS.includes(c.operator);

const isNumber = (c: AudienceConditionFormData) =>
  AUDIENCE_NUMBER_OPERATORS.includes(c.operator);

/** A row the API can count: an operator its field takes, and a valid value. */
const isFilled = (c: AudienceConditionFormData) =>
  AUDIENCE_OPERATORS[c.field].includes(c.operator) &&
  audienceConditionSchema.safeParse(c).success;

/** Each row with only what its operator reads. */
const toCondition = (c: AudienceConditionFormData): AudienceCondition => {
  const { field, operator } = c;

  if (isList(c)) return { field, operator, values: c.values };

  if (isNumber(c)) return { field, operator, number: c.number };

  return { field, operator };
};

/** The audience the API counts, leaving out rows still being filled in. */
export const audienceOf = (
  match: AudienceMatch,
  conditions: AudienceConditionFormData[],
): Required<
  Pick<MarketingAudiencePreviewRequestDto, "match" | "conditions">
> => ({
  match,
  conditions: conditions.flatMap((c) => (isFilled(c) ? [toCondition(c)] : [])),
});

const isPage = (c: AudienceConditionFormData) => c.field === "PAGE";

/** The rows the shop wrote, without the ones the channel card ticks in. */
export const withoutCardRows = (conditions: AudienceConditionFormData[]) =>
  conditions.filter((c) => !AUDIENCE_CARD_FIELDS.includes(c.field));

/** The ticked pages: the trang row's, or every one when there is none. */
export const pagesOf = (
  conditions: AudienceConditionFormData[],
  all: string[],
) => conditions.find(isPage)?.values ?? all;

/**
 * Rows with the ticks as one trang row, or none while all are ticked. Any
 * other card row goes too: an old saved Kênh row would filter unseen.
 */
export const withPages = (
  conditions: AudienceConditionFormData[],
  ticked: string[],
  all: string[],
): AudienceConditionFormData[] => {
  const rest = withoutCardRows(conditions);

  if (all.every((page) => ticked.includes(page))) return rest;

  return [...rest, { field: "PAGE", operator: "IN", values: ticked }];
};

/**
 * Who the shop ticked, only when they changed anything: the same audience
 * then shares one cached count instead of being counted twice.
 */
export const withPick = <T extends object>(
  audience: T,
  { excluded, only }: CustomerPick,
) =>
  only
    ? { ...audience, onlyCustomerIds: only }
    : excluded.length
      ? { ...audience, excludedCustomerIds: excluded }
      : audience;

type SendMessages = Pick<
  MarketingSendCreateRequestDto,
  "text" | "buttons" | "followUps"
>;

const buttonsOf = (buttons: MarketingButtonFormData[]) =>
  buttons.map(({ label, kind, value }) =>
    kind === "URL" ? { label, url: value } : { label, reply: value },
  );

/** Tin 1 as the send's text, the others as follow-ups, each with its buttons. */
export const messagesOf = ([
  first,
  ...rest
]: MarketingCustomSendFormData["messages"]): SendMessages => {
  const body: SendMessages = { text: first.text };

  if (first.buttons.length) body.buttons = buttonsOf(first.buttons);

  if (rest.length) {
    body.followUps = rest.map((m) =>
      m.buttons.length
        ? { text: m.text, buttons: buttonsOf(m.buttons) }
        : { text: m.text },
    );
  }

  return body;
};
