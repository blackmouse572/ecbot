import type { ToolActivityResponseDto } from "@repo/client";
import { useToolRuns, type ToolRunResponseDto } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Container, Heading, Table, Text } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { TOOL_CONSTANTS } from "../../constants";
import { ToolRunDialog } from "./tool-run-dialog";
import { ToolRunRow } from "./tool-run-row";

type Props = {
  toolId: string;
  activity?: ToolActivityResponseDto;
  /** Agent names by id, for the agent that made each run. */
  agentNames: Map<string, string>;
};

const PAGE_SIZE = TOOL_CONSTANTS.RUNS_PAGE_SIZE;

/** The tool's runs, newest first, a page at a time; a run opens its details,
 * so owners see it works before any settings. */
export const ToolRunsSection: FC<Props> = ({
  toolId,
  activity,
  agentNames,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const [pageIndex, setPageIndex] = useState(0);
  const [open, setOpen] = useState<ToolRunResponseDto | null>(null);
  const { runs, count, isLoading, isError } = useToolRuns(
    workspaceSlug,
    toolId,
    pageIndex + 1,
    PAGE_SIZE,
  );
  const stats = activity?.stats;
  const pageCount = Math.ceil(count / PAGE_SIZE);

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
          onOpen={() => setOpen(run)}
        />
      ))}
      {pageCount > 1 && (
        <Table.Pagination
          className="[&_p]:whitespace-nowrap"
          count={count}
          pageSize={PAGE_SIZE}
          pageIndex={pageIndex}
          pageCount={pageCount}
          canPreviousPage={pageIndex > 0}
          canNextPage={pageIndex + 1 < pageCount}
          previousPage={() => setPageIndex((page) => page - 1)}
          nextPage={() => setPageIndex((page) => page + 1)}
          translations={{
            of: t("general.of"),
            results: t("general.results"),
            pages: t("general.pages"),
            prev: t("general.prev"),
            next: t("general.next"),
          }}
        />
      )}
      <ToolRunDialog
        run={open}
        agentName={open ? (agentNames.get(open.chatbotId) ?? "") : ""}
        onClose={() => setOpen(null)}
      />
    </Container>
  );
};
