import type {
  AnalyticsTab,
  WorkspaceAnalytics,
} from "@/hooks/api/workspace-analytics";
import {
  IconHandStop,
  IconMessageChatbot,
  IconReceipt,
  IconUserPlus,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { TodayNumberCard } from "./today-number-card";
import { todayStats } from "./today-stats";

type Props = {
  /** The last 7 days, today included. */
  data: WorkspaceAnalytics;
  tabs: AnalyticsTab[];
  isLoading: boolean;
};

/** New customers, chats the bot closed alone, chats passed to the owner and
 * new orders: today against yesterday. Each needs its analytics tab. */
export const TodayNumbers: FC<Props> = ({ data, tabs, isLoading }) => {
  const { t } = useTranslation();
  const conversion = data.conversion?.daily ?? [];
  const bot = data.bot?.daily ?? [];
  const resolved = todayStats(bot.map((d) => d.botResolved));
  const handedOver = todayStats(bot.map((d) => d.handedOver));
  const chatsToday = resolved.today + handedOver.today;

  const cards = [
    {
      key: "newCustomers",
      tab: "conversion",
      icon: IconUserPlus,
      tone: "purple",
      ...todayStats(conversion.map((d) => d.newCustomers)),
    },
    {
      key: "botResolved",
      tab: "bot",
      icon: IconMessageChatbot,
      tone: "blue",
      unit: t("dashboard.today.numbers.chats"),
      share: chatsToday
        ? Math.round((resolved.today / chatsToday) * 100)
        : undefined,
      ...resolved,
    },
    {
      key: "handedOver",
      tab: "bot",
      icon: IconHandStop,
      tone: "orange",
      unit: t("dashboard.today.numbers.chats"),
      ...handedOver,
    },
    {
      key: "orders",
      tab: "conversion",
      icon: IconReceipt,
      tone: "green",
      ...todayStats(conversion.map((d) => d.orders)),
    },
  ] as const;

  const shown = cards.filter((card) => tabs.includes(card.tab));
  if (shown.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {shown.map(({ key, tab, ...card }) => (
        <TodayNumberCard
          key={key}
          label={t(`dashboard.today.numbers.${key}`)}
          isLoading={isLoading && !data[tab]}
          {...card}
        />
      ))}
    </div>
  );
};
