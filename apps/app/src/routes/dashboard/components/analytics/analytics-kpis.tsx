import type {
  AnalyticsTab,
  WorkspaceAnalytics,
} from "@/hooks/api/workspace-analytics";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { RateCard } from "./rate-card";
import { useAnalyticsFormat } from "./use-analytics-format";

type AnalyticsKpisProps = {
  data?: WorkspaceAnalytics;
  /** Tabs this member may see; a number shows only with its tab. */
  tabs: AnalyticsTab[];
  isLoading: boolean;
};

const GRID_COLS: Record<number, string> = {
  1: "md:grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-3",
};

/** One headline rate per tab as a ring, each against the period before. */
export const AnalyticsKpis: FC<AnalyticsKpisProps> = ({
  data,
  tabs,
  isLoading,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const cards = [
    {
      key: "conversionRate",
      tab: "conversion",
      value: data?.conversion?.conversionRate,
      tone: "blue",
    },
    {
      key: "positiveRate",
      tab: "marketing",
      value: data?.marketing?.positiveRate,
      tone: "green",
    },
    {
      key: "handoffRate",
      tab: "bot",
      value: data?.bot?.handoffRate,
      tone: "orange",
    },
  ] as const;
  const shown = cards.filter(
    (card) =>
      tabs.includes(card.tab as AnalyticsTab) &&
      (isLoading || card.value !== undefined),
  );

  if (shown.length === 0) {
    return null;
  }

  return (
    <div className={`grid grid-cols-1 gap-3 ${GRID_COLS[shown.length]}`}>
      {shown.map((card) => (
        <RateCard
          key={card.key}
          label={t(`dashboard.analytics.kpi.${card.key}`)}
          tone={card.tone}
          value={card.value?.current}
          format={f.percent}
          isLoading={isLoading}
          hint={t("dashboard.analytics.kpi.previous", {
            value: card.value ? f.percent(card.value.previous) : "–",
          })}
        />
      ))}
    </div>
  );
};
