import { Dither } from "@/components/common/dither/dither";
import type { MarketingOverviewResponseDto } from "@/hooks/api/marketing-overview";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useAnalyticsFormat } from "@/routes/dashboard/components/analytics/use-analytics-format";
import {
  Badge,
  Button,
  Container,
  Heading,
  Skeleton,
  Text,
  clx,
} from "@medusajs/ui";
import { Can } from "@repo/auth";
import { statChange } from "@repo/ui/charts";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { StageIcon } from "../../components/stage-icon";
import { useStageLabel } from "../../components/stage-label";
import { STAGE_TONE, TODO_STAGE } from "../../constants";
import type { StageKey } from "../../types";
import { customersAtStage } from "../../utils";

type OverviewTodosProps = {
  overview?: MarketingOverviewResponseDto;
  isLoading: boolean;
};

type Todo = MarketingOverviewResponseDto["todos"][number];

const CELL =
  "min-w-0 flex-1 basis-[280px] border-l border-t px-6 py-4 max-sm:px-4";

/**
 * "Việc nên làm tuần này": a tile for each stage with customers worth a
 * message (big count, who, its send, a dither in the stage colour), and the
 * stages with nobody to message as one short list beside them.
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

  /** The stage's name, linking to its customers. */
  const stageLink = (stage: StageKey, weight?: "plus") => (
    <Link
      to={customersAtStage(workspaceSlug, stage)}
      className="focus-visible:shadow-borders-focus group flex min-w-0 items-center gap-x-2 rounded-md outline-none"
    >
      <StageIcon stage={stage} size="small" />
      <Text
        size="small"
        weight={weight}
        leading="compact"
        className="truncate group-hover:underline"
      >
        {label(stage)}
      </Text>
    </Link>
  );

  /** "12 khách +2": the stage's customers and their change. */
  const stageCount = (stage: StageKey) => {
    const { current, previous } = atStage(stage);
    const change = statChange(current, previous);
    return (
      <Text
        size="xsmall"
        className="text-ui-fg-subtle flex shrink-0 gap-x-1.5 tabular-nums"
      >
        <span>
          {t("marketing.overview.customers", {
            count: current,
            value: f.number(current),
          })}
        </span>
        {!!change && (
          <span
            className={clx(
              change < 0 && "text-ui-tag-red-text",
              change > 0 && "text-ui-tag-green-text",
            )}
          >
            {f.signed(change)}
          </span>
        )}
      </Text>
    );
  };

  const tile = (todo: Todo) => {
    const stage = TODO_STAGE[todo.key];
    const tone = STAGE_TONE[stage];
    return (
      <div
        key={todo.key}
        data-testid={`todo-${todo.key}`}
        className={clx(CELL, "relative isolate flex flex-col gap-y-1")}
      >
        {tone !== "grey" && (
          <>
            <Dither
              tone={tone}
              cy="100%"
              rx={190}
              ry={78}
              className="max-sm:hidden"
            />
            <Dither
              tone={tone}
              cy="100%"
              rx={120}
              ry={46}
              className="sm:hidden"
            />
          </>
        )}
        <div className="flex items-center justify-between gap-x-3">
          {stageLink(stage, "plus")}
          {stageCount(stage)}
        </div>
        <span className="text-ui-fg-base mt-2 text-2xl font-medium leading-8 tabular-nums">
          {f.number(todo.count)}
        </span>
        <Text size="small" className="text-ui-fg-subtle">
          {t(`marketing.overview.todos.${todo.key}.what`, {
            count: todo.count,
          })}
        </Text>
        {todo.excluded > 0 && (
          <Text size="xsmall" className="text-ui-fg-muted">
            {t("marketing.overview.todos.excluded", {
              value: f.number(todo.excluded),
            })}
          </Text>
        )}
        <Can I="create" a="MARKETING">
          <Button
            size="small"
            variant="secondary"
            className="relative mt-3 self-start"
            asChild
          >
            <Link to={`send/${todo.key}`}>
              {t(`marketing.send.preset.${todo.key}.action`)}
            </Link>
          </Button>
        </Can>
      </div>
    );
  };

  const todos = overview?.todos ?? [];
  const toMessage = todos.filter((todo) => todo.count > 0);
  const rest = todos.filter((todo) => todo.count === 0);
  const total = overview?.todoTotal.count ?? 0;

  return (
    <Container className="overflow-hidden p-0">
      <div className="relative isolate flex items-center gap-x-2 px-6 py-4 max-sm:px-4">
        <Dither
          tone="green"
          cx="62%"
          rx={300}
          ry={56}
          className="max-sm:hidden"
        />
        <Dither tone="purple" rx={320} ry={56} className="max-sm:hidden" />
        <Heading level="h2">{t("marketing.overview.todos.title")}</Heading>
        {total > 0 && (
          <Badge size="2xsmall" color="grey" className="tabular-nums">
            {t("marketing.overview.customers", {
              count: total,
              value: f.number(total),
            })}
          </Badge>
        )}
      </div>
      {/* Cells wrap and stretch to fill each row; each draws its own top and
          left border, and the -1px shift hides the ones on the outer edge
          (data-clips-edges tells the e2e edge check this cut is meant). */}
      <div data-clips-edges className="overflow-hidden border-t">
        <div className="-ml-px -mt-px flex flex-wrap">
          {isLoading || !overview
            ? Array.from({ length: 3 }, (_, i) => (
                <div key={i} data-testid="todo-skeleton" className={CELL}>
                  <Skeleton className="h-28 w-full" />
                </div>
              ))
            : toMessage.map(tile)}
          {overview && rest.length > 0 && (
            <div
              data-testid="not-needed"
              className={clx(CELL, "bg-ui-bg-subtle flex flex-col gap-y-2")}
            >
              <Text size="xsmall" className="text-ui-fg-muted">
                {t("marketing.overview.todos.notNeeded")}
              </Text>
              <ul className="flex flex-col gap-y-2">
                {rest.map((todo) => {
                  const stage = TODO_STAGE[todo.key];
                  return (
                    <li
                      key={todo.key}
                      className="flex items-center justify-between gap-x-3"
                    >
                      {stageLink(stage)}
                      {stageCount(stage)}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Container>
  );
};
