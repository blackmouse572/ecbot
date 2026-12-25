import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { statChange } from "@repo/ui/charts";
import {
  IconFileText,
  IconMessageReply,
  IconSend,
  IconShoppingBag,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ResultCard } from "./result-card";

type OverviewHealthProps = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
  /** Length of the range the comparison covers. */
  days: number;
};

/**
 * What marketing did over the range against the range before: offers
 * sent, customers who replied, orders after an offer and posts published,
 * each with its change and two short bars. Dừng nhận tin stays on Chiến
 * dịch.
 */
export const OverviewHealth: FC<OverviewHealthProps> = ({
  overview,
  isLoading,
  days,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const h = overview?.health;

  const count = (current?: number, previous?: number) => {
    const change = statChange(current, previous);
    return change ? { change: f.signed(change), better: change > 0 } : {};
  };
  const pair = (previous: number, current: number, format = f.number) => ({
    before: [previous, format(previous)] as [number, string],
    now: [current, format(current)] as [number, string],
  });

  return (
    <div
      data-testid="overview-results"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <ResultCard
        icon={<IconSend />}
        label={t("marketing.overview.health.sent")}
        value={h && f.number(h.sent)}
        {...count(h?.sent, h?.sentPrevious)}
        compare={h && pair(h.sentPrevious, h.sent)}
        days={days}
        isLoading={isLoading}
      />
      <ResultCard
        icon={<IconMessageReply />}
        label={t("marketing.overview.health.replied")}
        value={h && f.number(h.replied)}
        {...count(h?.replied, h?.repliedPrevious)}
        compare={h && pair(h.repliedPrevious, h.replied)}
        days={days}
        isLoading={isLoading}
      />
      <ResultCard
        icon={<IconShoppingBag />}
        label={t("marketing.overview.health.orders")}
        value={h && f.number(h.orders)}
        {...count(h?.orders, h?.ordersPrevious)}
        compare={h && pair(h.ordersPrevious, h.orders)}
        days={days}
        isLoading={isLoading}
      />
      <ResultCard
        icon={<IconFileText />}
        label={t("marketing.overview.health.posts")}
        value={h && f.number(h.posts)}
        {...count(h?.posts, h?.postsPrevious)}
        compare={h && pair(h.postsPrevious, h.posts)}
        days={days}
        isLoading={isLoading}
      />
    </div>
  );
};
