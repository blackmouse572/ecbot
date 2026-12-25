import type {
  MarketingOverviewTodoDto,
  AccountGetDetailResponseDto,
} from "@repo/client";
import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";
import type { StepFormData } from "./marketing-send-custom/steps";
import type { MarketingOverviewStageDto } from "@/hooks/api/marketing-overview";
import type {
  MarketingAudienceConditionRequestDto,
  MarketingAudiencePreviewRequestDto,
  MarketingStepRequestDto,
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

export type MarketingStepType = MarketingStepRequestDto["type"];

/** What a step's card needs to show and change the steps. */
export type FlowEditProps = {
  /** The text of Tin 1, Tin 2 and on. */
  messages: string[];
  tags: CustomerTagGetResponseDto[];
  /** Hours since the start at each Chờ with a send after it. */
  hours: Map<string, number>;
  /** The channels the audience is on, for the free window warning. */
  platforms: AccountGetDetailResponseDto["type"][];
  /** No more steps fit. */
  full: boolean;
  onChange: (key: string, patch: Partial<StepFormData>) => void;
  onRemove: (key: string) => void;
};

/**
 * Who the shop ticked in Khách sẽ nhận tin: everyone less `excluded`, or,
 * after Bỏ chọn tất cả, only the customers in `only`.
 */
export type CustomerPick = {
  excluded: string[];
  only: string[] | null;
};

/** Tuần and Tháng draw the calendar; Danh sách is the table. */
export type CalendarView = "week" | "month";

export type PostView = CalendarView | "list";

/** Bài đăng's top tabs: the calendar, then what the AI writes from. */
export type PostPart = "calendar" | "messages" | "voice" | "competitors";

/** One drawer of the content profile (posts/profile/:section). */
export type ProfileSection =
  | "messages"
  | "pillars"
  | "voice"
  | "samples"
  | "facts"
  | "competitor"
  | "dates";

/** One row of the Tổng quan to-do list: one job, one button. */
export type OverviewJob =
  | { kind: "send"; key: MarketingOverviewTodoDto["key"]; count: number }
  | { kind: "review"; count: number; occasion?: { name: string; date: string } }
  | { kind: "occasion"; name: string; date: string };
