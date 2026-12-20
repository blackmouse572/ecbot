import i18n from "@/i18n";
import z from "zod/v4";
import { ACQUISITION_SOURCES, TEAM_SIZES } from "./constants";

export const onboardWelcomeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, i18n.t("errors.required"))
    .max(255, i18n.t("errors.maxLength", { maxLength: 255 })),
  type: z.string(),
});

export type OnboardWelcomeValues = z.infer<typeof onboardWelcomeSchema>;

export const onboardTeamSchema = z.object({
  teamSize: z.enum(TEAM_SIZES, {
    error: i18n.t("onboard.team.errors.teamSize"),
  }),
  acquisitionSource: z.enum(ACQUISITION_SOURCES).optional(),
});

export type OnboardTeamValues = z.infer<typeof onboardTeamSchema>;
