import type { ToolActivityResponseDto } from "@repo/client";
import { ToolRunsDrawer } from "@/components/tool-runs/tool-runs-drawer";
import { useInfiniteToolRuns, useToolRuns } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table";
import { Button, Container, Heading, Text } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { TOOL_CONSTANTS } from "../../constants";
import { ToolRunRow } from "./tool-run-row";

type Props = {
  toolId: string;
  activity?: ToolActivityResponseDto;
  /** Agent names by id, for the agent that made each run. */
  agentNames: Map<string, string>;
};

/** The tool's newest runs, so owners see it works before any settings. A run
 * opens the run drawer on it, where older runs load as it scrolls. */
export const ToolRunsSection: FC<Props> = ({
  toolId,
  activity,
  agentNames,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const [drawer, setDrawer] = useState<{ runId?: string } | null>(null);
  const { runs, count, isLoading, isError } = useToolRuns(
    workspaceSlug,
    toolId,
    1,
    TOOL_CONSTANTS.RUNS_PAGE_SIZE,
  );
  const all = useInfiniteToolRuns(workspaceSlug, toolId, {
    enabled: !!drawer,
  });
  const stats = activity?.stats;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4">
        <Heading level="h2">{t("tools.details.runs.title")}</Heading>
        {stats && stats.total > 0 && (
          <Text size="small" className="text-ui-fg-subtle tabular-nums">
            {t("tools.details.runs.summary", {
              count: stats.total,
              failed: stats.error + stats.timeout,
            })}
          </Text>
        )}
      </div>
      {isError && (
        <Text size="small" className="text-ui-fg-error px-6 py-4">
          {t("tools.details.runs.failed")}
        </Text>
      )}
      {!isLoading && !isError && count === 0 && (
        <Text size="small" className="text-ui-fg-muted px-6 py-4">
          {t("tools.details.runs.empty")}
        </Text>
      )}
      {runs.map((run) => (
        <ToolRunRow
          key={run.id}
          run={run}
          agentName={agentNames.get(run.chatbotId) ?? ""}
          onOpen={() => setDrawer({ runId: run.id })}
        />
      ))}
      {count > runs.length && (
        <div className="px-6 py-3">
          <Button
            size="small"
            variant="transparent"
            className="text-ui-fg-interactive"
            onClick={() => setDrawer({})}
          >
            {t("tools.details.runs.viewAll", { count })}
          </Button>
        </div>
      )}
      <ToolRunsDrawer
        // Remount per open, so each opens expanded on the run pressed.
        key={drawer?.runId ?? "all"}
        open={!!drawer}
        onOpenChange={(open) => !open && setDrawer(null)}
        title={t("tools.details.runs.drawerTitle")}
        subtitle={t("tools.details.runs.drawerSubtitle")}
        query={all}
        openRunId={drawer?.runId}
        rowTitle={(run) => (
          <ChatbotNameCell name={agentNames.get(run.chatbotId) ?? ""} />
        )}
      />
    </Container>
  );
};
