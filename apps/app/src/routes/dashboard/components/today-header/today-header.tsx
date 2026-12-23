import { Dither } from "@/components/common/dither/dither";
import type {
  AnalyticsTab,
  WorkspaceAnalytics,
} from "@/hooks/api/workspace-analytics";
import { useDate } from "@/hooks/use-date";
import { Container, Heading, Skeleton, Text } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import { useMemo, type FC } from "react";
import { Trans, useTranslation } from "react-i18next";
import { GREETING_UNTIL } from "../../constants";
import { useAttentionTiles } from "../../hooks/use-attention-tiles";
import { todayStats } from "../today-numbers/today-stats";
import { ReplyFirstCard } from "./reply-first-card";

type Props = {
  /** The last 7 days, today included. */
  data: WorkspaceAnalytics;
  tabs: AnalyticsTab[];
  /** The 7-day analytics are still on their way. */
  isLoading: boolean;
};

const strong = <span className="text-ui-fg-base font-medium tabular-nums" />;

/**
 * The top of Hôm nay: today's date, a greeting, one sentence on what the bot
 * did today and how much is left for the owner, and the customer to answer
 * first.
 */
export const TodayHeader: FC<Props> = ({ data, tabs, isLoading }) => {
  const { t, i18n } = useTranslation();
  const { formatDate } = useDate();
  const number = useMemo(
    () => new Intl.NumberFormat(i18n.language),
    [i18n.language],
  );
  const ability = useAbility();
  const attention = useAttentionTiles();
  const tasks = attention.tiles.length;
  const now = new Date();
  const greeting =
    GREETING_UNTIL.find(([until]) => now.getHours() < until)?.[1] ?? "evening";

  const resolved =
    tabs.includes("bot") && data.bot
      ? todayStats(data.bot.daily.map((d) => d.botResolved)).today
      : undefined;
  const orders =
    tabs.includes("conversion") && data.conversion
      ? todayStats(data.conversion.daily.map((d) => d.orders)).today
      : undefined;
  // "Handled 0 chats and logged 0 orders" reads as a failure on a quiet
  // morning or before the first agent, so the sentence waits for some work,
  // and names only what the member may see.
  const done =
    (resolved ?? 0) + (orders ?? 0) === 0
      ? undefined
      : resolved === undefined
        ? "doneOrders"
        : orders === undefined
          ? "doneBot"
          : "done";

  return (
    <Container className="relative overflow-hidden px-6 py-5">
      <Dither tone="blue" width={360} height={132} className="max-md:hidden" />
      {/* On a phone the text spans the card, so the dither keeps to the
          corner right of the date and fades out before the greeting. */}
      <Dither tone="blue" width={160} height={72} className="md:hidden" />
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-y-1">
          <Text size="small" className="text-ui-fg-subtle">
            {formatDate(now, "EEEE d MMM")}
          </Text>
          <Heading level="h1" className="animate-text-rise text-2xl">
            {t(`dashboard.today.greeting.${greeting}`)}
          </Heading>
          {/* "Nothing is waiting" must not show before the counts are in. */}
          {isLoading || attention.isLoading ? (
            <Skeleton
              data-testid="today-summary-loading"
              className="my-0.5 h-4 w-full max-w-sm"
            />
          ) : (
            <Text
              data-testid="today-summary"
              className="text-ui-fg-subtle animate-text-rise-late"
            >
              {done && (
                <>
                  <Trans
                    i18nKey={`dashboard.today.summary.${done}`}
                    values={{
                      resolved: number.format(resolved ?? 0),
                      orders: number.format(orders ?? 0),
                    }}
                    components={{ b: strong }}
                  />{" "}
                </>
              )}
              {tasks > 0 ? (
                <Trans
                  i18nKey="dashboard.today.summary.tasks"
                  count={tasks}
                  components={{ b: strong }}
                />
              ) : (
                t("dashboard.today.summary.noTasks")
              )}
            </Text>
          )}
        </div>
        {ability.can("read", "CONVERSATION") && <ReplyFirstCard />}
      </div>
    </Container>
  );
};
