import { useChatbots } from "@/hooks/api/chatbot";
import {
  getToolkitSlug,
  useGetTool,
  useGetToolkitDetail,
  useToolActivity,
} from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { TwoColumnPageSkeleton } from "@repo/ui/common-components";
import { SingleColumnPage } from "@repo/ui/layout";
import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import {
  ToolAgentsSection,
  ToolCallSection,
  ToolGeneralSection,
  ToolMcpSection,
  ToolRunsSection,
  ToolTestDrawer,
} from "./components";

/** Enough for every agent a shop has; the page lists them all with a switch. */
const AGENTS_PAGE = { perPage: 100 };

/**
 * A tool's page: what it does and whether it works first (recent runs, the
 * agents using it), the technical settings below.
 */
export function ToolDetail() {
  const { toolId = "" } = useParams<{ toolId: string }>();
  const { workspaceSlug } = useWorkspaceParams();
  const [testing, setTesting] = useState(false);

  const { tool, isLoading, isError, error } = useGetTool(
    workspaceSlug,
    toolId,
    { enabled: !!toolId },
  );
  const { activity } = useToolActivity(workspaceSlug, toolId);
  const { chatbots } = useChatbots(AGENTS_PAGE);
  const agents = useMemo(() => chatbots ?? [], [chatbots]);
  const agentNames = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent.name])),
    [agents],
  );

  const toolkitSlug = getToolkitSlug(tool);
  const { toolkit } = useGetToolkitDetail(workspaceSlug, toolkitSlug ?? "", {
    enabled: !!toolkitSlug,
  });

  if (isError) {
    throw error;
  }

  if (isLoading || !tool) {
    return <TwoColumnPageSkeleton mainSections={2} sidebarSections={1} />;
  }

  const isHttp = tool.kind === "HTTP";

  return (
    <SingleColumnPage>
      <ToolGeneralSection
        item={tool}
        onTest={isHttp ? () => setTesting(true) : undefined}
      />
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[3fr_2fr]">
        <ToolRunsSection
          toolId={toolId}
          activity={activity}
          agentNames={agentNames}
        />
        <ToolAgentsSection
          toolId={tool.id}
          agents={agents}
          enabledIds={activity?.chatbotIds}
        />
      </div>
      {isHttp && <ToolCallSection item={tool} />}
      {tool.kind === "MCP" && <ToolMcpSection item={tool} toolkit={toolkit} />}
      {isHttp && (
        <ToolTestDrawer item={tool} open={testing} onOpenChange={setTesting} />
      )}
    </SingleColumnPage>
  );
}
