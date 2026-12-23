import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { Button, Text } from "@medusajs/ui";
import { Can } from "@repo/auth";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { StageIcon } from "../../components/stage-icon";
import { TODO_STAGE } from "../../constants";

type Props = { todos: MarketingOverviewResponseDto["todos"] };

/** "Nên làm trước": the first stage with customers to message, and one tap
 * to its send. Hidden when nobody needs a message. */
export const OverviewDoFirst: FC<Props> = ({ todos }) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const first = todos.find((todo) => todo.count > 0);

  if (!first) return null;

  return (
    <div
      data-testid="do-first"
      className="bg-ui-bg-base shadow-elevation-card-rest animate-reveal flex w-full flex-col gap-y-2 rounded-lg p-3"
    >
      <Text size="xsmall" className="text-ui-fg-muted">
        {t("marketing.overview.hero.doFirst")}
      </Text>
      <div className="flex items-center gap-x-3">
        <StageIcon stage={TODO_STAGE[first.key]} size="small" />
        <Text
          size="small"
          weight="plus"
          leading="compact"
          className="min-w-0 flex-1"
        >
          {t(`marketing.overview.todos.${first.key}.title`, {
            count: first.count,
            value: f.number(first.count),
          })}
        </Text>
        <Can I="create" a="MARKETING">
          <Button size="small" asChild>
            <Link to={`send/${first.key}`}>
              {t(`marketing.send.preset.${first.key}.action`)}
            </Link>
          </Button>
        </Can>
      </div>
    </div>
  );
};
