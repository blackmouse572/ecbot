import type { MarketingAudiencePreviewRequestDto } from "@/hooks/api/marketing-sends";
import {
  AUDIENCE_LIST_OPERATORS,
  AUDIENCE_NUMBER_OPERATORS,
} from "../constants";
import type { AudienceConditionFormData } from "../schemas";
import type { AudienceCondition, AudienceMatch } from "../types";

const isList = (c: AudienceConditionFormData) =>
  AUDIENCE_LIST_OPERATORS.includes(c.operator);

const isNumber = (c: AudienceConditionFormData) =>
  AUDIENCE_NUMBER_OPERATORS.includes(c.operator);

/** A row the API can count: its values or number are filled in. */
const isFilled = (c: AudienceConditionFormData) =>
  isList(c) ? c.values.length > 0 : isNumber(c) ? c.number !== undefined : true;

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

const isChannel = (c: AudienceConditionFormData) => c.field === "CHANNEL";

export const withoutChannels = (conditions: AudienceConditionFormData[]) =>
  conditions.filter((c) => !isChannel(c));

/** The ticked channels: the Kênh row's, or every one when there is none. */
export const channelsOf = (
  conditions: AudienceConditionFormData[],
  all: string[],
) => conditions.find(isChannel)?.values ?? all;

/** Rows with the ticks as one Kênh row, or none while all are ticked. */
export const withChannels = (
  conditions: AudienceConditionFormData[],
  ticked: string[],
  all: string[],
): AudienceConditionFormData[] => {
  const rest = withoutChannels(conditions);

  if (all.every((platform) => ticked.includes(platform))) return rest;

  return [...rest, { field: "CHANNEL", operator: "IN", values: ticked }];
};

/**
 * Unticked customers, only when there are some: the same audience then
 * shares one cached count instead of being counted twice.
 */
export const withExcluded = <T extends object>(
  audience: T,
  excluded: string[],
) =>
  excluded.length ? { ...audience, excludedCustomerIds: excluded } : audience;
