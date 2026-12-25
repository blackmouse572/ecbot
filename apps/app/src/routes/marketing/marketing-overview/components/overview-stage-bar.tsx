import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { useStageLabel } from "../../components/stage-label";
import { STAGE_BAR_CLASS } from "../../constants";

type Props = { stages: MarketingOverviewResponseDto["stages"] };

/** Every customer on the journey as one bar split by stage; the rows under
 * it carry the counts. */
export const OverviewStageBar: FC<Props> = ({ stages }) => {
  const f = useAnalyticsFormat();
  const label = useStageLabel();
  const total = stages.reduce((sum, s) => sum + s.current, 0);

  if (!total) return null;

  return (
    <div
      data-testid="stage-bar"
      role="img"
      aria-label={stages
        .map((s) => `${label(s.stage)} ${f.number(s.current)}`)
        .join(", ")}
      className="flex h-2 gap-0.5"
    >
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
  );
};
