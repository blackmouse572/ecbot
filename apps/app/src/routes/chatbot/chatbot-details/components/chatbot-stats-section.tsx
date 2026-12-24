import { useWorkspaceAnalytics } from "@/hooks/api/workspace-analytics";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { clx } from "@medusajs/ui";
import { statChange } from "@repo/ui/charts";
import type { AnalyticsBotChatbotCountsDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ChatbotStatCard } from "./chatbot-stat-card";

const BOT_TAB = ["bot" as const];

type Props = { chatbotId: string };

type Week = { conversations: number; resolved: number; handedOver: number };

/**
 * The API gives each agent's week as rates (one decimal); the page says them
 * as counts ("16 trên 19 cuộc"). Back to a count is exact under 1,000
 * conversations a week, far more than one shop's agent gets.
 */
const weekOf = (
  rows: AnalyticsBotChatbotCountsDto[] | undefined,
  id: string,
): Week | undefined => {
  if (!rows) return undefined;
  const row = rows.find((r) => r.id === id);
  if (!row) return { conversations: 0, resolved: 0, handedOver: 0 };
  const count = (rate: number) => Math.round((rate * row.conversations) / 100);

  return {
    conversations: row.conversations,
    resolved: count(row.botResolvedRate),
    handedOver: count(row.handoffRate),
  };
};

/**
 * The agent's last 7 days from the dashboard's bot analytics: conversations
 * against the week before, how many it answered alone and handed over (with
 * last week in words, not points), and how fast it first replies. An agent
 * with no conversations in a week has no row for it, so it reads as zero.
 */
export const ChatbotStatsSection: FC<Props> = ({ chatbotId }) => {
  const { t } = useTranslation();
  const { data, isLoading } = useWorkspaceAnalytics("7d", BOT_TAB);
  const f = useAnalyticsFormat();

  const now = weekOf(data.bot?.byChatbot, chatbotId);
  // Undefined for a response cached before the API sent the week before.
  const before = weekOf(data.bot?.byChatbotPrevious, chatbotId);
  const firstReply = data.bot?.byChatbot.find(
    (r) => r.id === chatbotId,
  )?.firstReplySeconds;

  const change =
    now && before && statChange(now.conversations, before.conversations);
  const conversationsUnit = (count: number) =>
    t("chatbot.details.stats.unit", { count });

  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
        <ChatbotStatCard
          isLoading={isLoading}
          label={t("chatbot.details.stats.conversations")}
          value={now && f.number(now.conversations)}
          unit={now && conversationsUnit(now.conversations)}
        >
          {change != null && change !== 0 && (
            <span
              className={clx(
                change > 0 ? "text-ui-tag-green-text" : "text-ui-tag-red-text",
              )}
            >
              {t("general.changeVsLastWeek", { value: f.signed(change) })}
            </span>
          )}
        </ChatbotStatCard>
        <ChatbotStatCard
          isLoading={isLoading}
          label={t("chatbot.details.stats.botResolved")}
          value={now && f.number(now.resolved)}
          unit={
            now &&
            t("chatbot.details.stats.ofTotal", {
              total: f.number(now.conversations),
              count: now.conversations,
            })
          }
          bar={
            now && {
              value: now.resolved,
              max: now.conversations,
              label: t("chatbot.details.stats.botResolved"),
            }
          }
        >
          {before &&
            t("chatbot.details.stats.lastWeekOf", {
              value: f.number(before.resolved),
              total: f.number(before.conversations),
            })}
        </ChatbotStatCard>
        <ChatbotStatCard
          isLoading={isLoading}
          label={t("chatbot.details.stats.handedOver")}
          value={now && f.number(now.handedOver)}
          unit={now && conversationsUnit(now.handedOver)}
        >
          {before &&
            t("chatbot.details.stats.lastWeekCount", {
              value: f.number(before.handedOver),
              count: before.handedOver,
            })}
        </ChatbotStatCard>
        <FirstReplyCard
          isLoading={isLoading}
          seconds={now?.conversations ? firstReply : undefined}
        />
      </div>
    </div>
  );
};

/** Median seconds to the first bot reply: seconds under a minute, then minutes. */
const FirstReplyCard: FC<{ seconds?: number; isLoading?: boolean }> = ({
  seconds,
  isLoading,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const minutes = seconds !== undefined && seconds >= 60;
  const value =
    seconds === undefined
      ? undefined
      : minutes
        ? Math.round(seconds / 60)
        : seconds;

  return (
    <ChatbotStatCard
      isLoading={isLoading}
      label={t("chatbot.details.stats.firstReply")}
      value={value === undefined ? undefined : f.number(value)}
      unit={t(
        minutes
          ? "chatbot.details.stats.minutes"
          : "chatbot.details.stats.seconds",
        { count: value ?? 0 },
      )}
    >
      {value !== undefined && t("chatbot.details.stats.firstReplyHint")}
    </ChatbotStatCard>
  );
};
