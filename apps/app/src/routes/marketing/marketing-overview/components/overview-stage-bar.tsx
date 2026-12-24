import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Text, clx } from "@medusajs/ui";
import { statChange } from "@repo/ui/charts";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useStageLabel } from "../../components/stage-label";
import { STAGE_BAR_CLASS } from "../../constants";

type Props = { stages: MarketingOverviewResponseDto["stages"] };

/** Every customer on the journey as one bar split by stage, then each
 * stage's count and its change over the range. */
export const OverviewStageBar: FC<Props> = ({ stages }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const label = useStageLabel();
  const total = stages.reduce((sum, s) => sum + s.current, 0);

  return (
    <div data-testid="stage-bar" className="flex flex-col gap-y-2">
      <Text size="xsmall" className="text-ui-fg-muted">
        {t("marketing.overview.hero.stages", { value: f.number(total) })}
      </Text>
      {total > 0 && (
        <div aria-hidden className="flex h-2 gap-0.5">
          {stages
            .filter((s) => s.current > 0)
            .map((s) => (
              <span
                key={s.stage}
                style={{ flexGrow: s.current }}
                className={clx(
                  "animate-reveal rounded-sm",
                  STAGE_BAR_CLASS[s.stage],
                )}
              />
            ))}
        </div>
      )}
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {stages.map((s) => {
          const change = statChange(s.current, s.previous);
          return (
            <li
              key={s.stage}
              className="txt-compact-xsmall flex items-center gap-x-1.5 tabular-nums"
            >
              <span
                aria-hidden
                className={clx("size-2 rounded-sm", STAGE_BAR_CLASS[s.stage])}
              />
              <span className="text-ui-fg-subtle">{label(s.stage)}</span>
              <span className="text-ui-fg-base">{f.number(s.current)}</span>
              {!!change && (
                <span
                  className={
                    change > 0
                      ? "text-ui-tag-green-text"
                      : "text-ui-tag-red-text"
                  }
                >
                  {f.signed(change)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};
