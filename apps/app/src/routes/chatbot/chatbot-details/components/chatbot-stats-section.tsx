import { useWorkspaceAnalytics } from "@/hooks/api/workspace-analytics";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { StatCard } from "@repo/ui/charts";
import type { AnalyticsBotChatbotCountsDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

const BOT_TAB = ["bot" as const];

type Props = { chatbotId: string };

type Metric = "conversations" | "botResolvedRate" | "handoffRate";

/**
 * The agent's last 7 days from the dashboard's bot analytics, against the 7
 * days before. An agent with no conversations in a week has no row for it,
 * so that week reads as zero.
 */
export const ChatbotStatsSection: FC<Props> = ({ chatbotId }) => {
  const { t } = useTranslation();
  const { data, isLoading } = useWorkspaceAnalytics("7d", BOT_TAB);
  const f = useAnalyticsFormat();

  // Undefined while loading, or (for last week) from a response cached
  // before the API sent it.
  const valueIn = (
    rows: AnalyticsBotChatbotCountsDto[] | undefined,
    key: Metric,
  ) => (rows ? (rows.find((r) => r.id === chatbotId)?.[key] ?? 0) : undefined);

  // A count changes by its difference, a rate in points (DESIGN.md).
  const card = (
    label: string,
    key: Metric,
    rate = false,
    lowerIsBetter = false,
  ) => (
    <StatCard
      label={t(label)}
      current={valueIn(data.bot?.byChatbot, key)}
      previous={valueIn(data.bot?.byChatbotPrevious, key)}
      format={rate ? f.percent : f.number}
      formatChange={(diff) =>
        rate
          ? t("general.changePoints", { value: f.signed(diff) })
          : t("general.changeVsLastWeek", { value: f.signed(diff) })
      }
      rate={rate}
      lowerIsBetter={lowerIsBetter}
      isLoading={isLoading}
    />
  );

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {card("chatbot.details.stats.conversations", "conversations")}
      {card("chatbot.details.stats.botResolved", "botResolvedRate", true)}
      {card("chatbot.details.stats.handedOver", "handoffRate", true, true)}
    </div>
  );
};
