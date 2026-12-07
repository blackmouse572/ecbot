import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Button, Container, Heading, Skeleton, Text, clx } from "@medusajs/ui";
import { Can } from "@repo/auth";
import { statChange } from "@repo/ui/charts";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { StageIcon } from "../../components/stage-icon";
import { useStageLabel } from "../../components/stage-label";
import { TODO_STAGE } from "../../constants";
import type { StageKey } from "../../types";
import { customersAtStage } from "../../utils";

type OverviewTodosProps = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
};

/**
 * "Việc nên làm": one row per stage with the customers worth a message. Each
 * row also carries the stage's customers and their change, and opens them.
 */
export const OverviewTodos: FC<OverviewTodosProps> = ({
  overview,
  isLoading,
}) => {
  const { t } = useTranslation();
  const f = useAnalyticsFormat();
  const label = useStageLabel();
  const { workspaceSlug } = useWorkspaceParams();
  // Lâu không nhắn has no count at the start of the range, so no change.
  const atStage = (stage: StageKey) => {
    if (stage === "DORMANT") return { current: overview?.dormant ?? 0 };
    const row = overview?.stages.find((s) => s.stage === stage);
    return { current: row?.current ?? 0, previous: row?.previous };
  };

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-x-4">
        <Heading level="h2">{t("marketing.overview.todos.title")}</Heading>
        {overview && (
          <div className="flex shrink-0 flex-col sm:items-end">
            <Text size="xlarge" weight="plus" className="tabular-nums">
              {f.number(overview.todoTotal.count)}
            </Text>
            <Text size="xsmall" className="text-ui-fg-subtle">
              {t("marketing.overview.todos.total", {
                value: f.number(overview.todoTotal.excluded),
              })}
            </Text>
          </div>
        )}
      </div>
      {isLoading || !overview
        ? Array.from({ length: 6 }, (_, i) => (
            <div key={i} data-testid="todo-skeleton" className="px-6 py-4">
              <Skeleton className="h-9 w-full" />
            </div>
          ))
        : overview.todos.map((todo) => {
            const stage = TODO_STAGE[todo.key];
            const { current, previous } = atStage(stage);
            const change = statChange(current, previous);
            return (
              <div
                key={todo.key}
                data-testid={`todo-${todo.key}`}
                className="grid grid-cols-1 gap-3 px-6 py-4 md:grid-cols-[200px_1fr_auto] md:items-center md:gap-x-6"
              >
                <Link
                  to={customersAtStage(workspaceSlug, stage)}
                  className="focus-visible:shadow-borders-focus group flex items-center gap-x-3 justify-self-start rounded-md outline-none"
                >
                  <StageIcon stage={stage} />
                  <div>
                    <Text
                      size="small"
                      weight="plus"
                      leading="compact"
                      className="group-hover:underline"
                    >
                      {label(stage)}
                    </Text>
                    <Text
                      size="xsmall"
                      className="text-ui-fg-subtle flex gap-x-1.5 tabular-nums"
                    >
                      <span>
                        {t("marketing.overview.customers", {
                          count: current,
                          value: f.number(current),
                        })}
                      </span>
                      {change !== null && (
                        <span
                          className={clx(
                            change === 0 && "text-ui-fg-muted",
                            change < 0 && "text-ui-tag-red-text",
                            change > 0 && "text-ui-tag-green-text",
                          )}
                        >
                          {f.signed(change)}
                        </span>
                      )}
                    </Text>
                  </div>
                </Link>
                <div className="flex flex-col gap-y-1">
                  {todo.count > 0 ? (
                    <Text size="base" weight="plus" leading="compact">
                      {t(`marketing.overview.todos.${todo.key}.title`, {
                        count: todo.count,
                        value: f.number(todo.count),
                      })}
                    </Text>
                  ) : (
                    <Text size="small" leading="compact">
                      {t("marketing.overview.todos.none")}
                    </Text>
                  )}
                  {todo.excluded > 0 && (
                    <Text
                      size="small"
                      leading="compact"
                      className="text-ui-fg-subtle"
                    >
                      {t("marketing.overview.todos.excluded", {
                        value: f.number(todo.excluded),
                      })}
                    </Text>
                  )}
                </div>
                {todo.count > 0 && (
                  <Can I="create" a="MARKETING">
                    <Button
                      size="small"
                      variant="secondary"
                      className="justify-self-start"
                      asChild
                    >
                      <Link to={`send/${todo.key}`}>
                        {t(`marketing.send.preset.${todo.key}.action`)}
                      </Link>
                    </Button>
                  </Can>
                )}
              </div>
            );
          })}
    </Container>
  );
};
