import type { WorkSpaceCreateRequestDto } from "@repo/client";

/** The welcome screen's "Other" business type: the builder then starts on
 * its describe step instead of a template. */
export const OTHER_BUSINESS_TYPE = "other";

/** Longest name part kept in a suffixed workspace address. */
export const SUFFIXED_SLUG_BASE_LENGTH = 40;

/** Sign-up screen 2: how many people reply to customer messages. */
export const TEAM_SIZES = [
  "SOLO",
  "TWO_TO_FIVE",
  "SIX_TO_TWENTY",
  "OVER_TWENTY",
] as const satisfies readonly NonNullable<
  WorkSpaceCreateRequestDto["teamSize"]
>[];

/** Sign-up screen 2: where the owner heard about Ecbot (attribution only). */
export const ACQUISITION_SOURCES = [
  "FACEBOOK",
  "TIKTOK",
  "GOOGLE",
  "FRIEND",
  "COMMUNITY",
  "OTHER",
] as const satisfies readonly NonNullable<
  WorkSpaceCreateRequestDto["acquisitionSource"]
>[];

/** Sign-up screens before the dashboard: the shop, where orders go, the team. */
export const SIGNUP_STEPS = 3;
