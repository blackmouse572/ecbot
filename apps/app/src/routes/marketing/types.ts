import type { MarketingOverviewStageDto } from "@/hooks/api/marketing-overview";
import type {
  MarketingAudienceConditionRequestDto,
  MarketingAudiencePreviewRequestDto,
} from "@repo/client";

export type JourneyStage = MarketingOverviewStageDto["stage"];

/** A journey stage, or "Lâu không nhắn", which is computed and not a stage. */
export type StageKey = JourneyStage | "DORMANT";

export type AudienceCondition = MarketingAudienceConditionRequestDto;
export type AudienceField = AudienceCondition["field"];
export type AudienceOperator = AudienceCondition["operator"];
export type AudienceMatch = NonNullable<
  MarketingAudiencePreviewRequestDto["match"]
>;
