import type { AgentSuggestion } from "@repo/agent-blueprint";
import {
  agentBuilderWorkspaceControllerSuggestToolsV1,
  agentBuilderWorkspaceControllerSuggestV1,
  agentBuilderWorkspaceControllerWarmV1,
  type AgentBuilderSuggestToolsRequestDto,
  type AgentBuilderToolPickDto,
} from "@repo/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useWorkspace } from "./workspace";

export const useAgentBuilderSuggest = () => {
  const { workspace } = useWorkspace();
  return useMutation({
    mutationFn: (description: string) =>
      agentBuilderWorkspaceControllerSuggestV1({
        path: { workspace: workspace!.slug },
        body: { description },
      }).then(
        (res) =>
          ((res as { data?: { data?: AgentSuggestion } }).data?.data ??
            null) as AgentSuggestion | null,
      ),
  });
};

/** Wakes the AI service, which scales to zero, before a description is sent (#256). */
export const useAgentBuilderWarm = () => {
  const { workspace } = useWorkspace();
  return useMutation({
    mutationFn: () =>
      agentBuilderWorkspaceControllerWarmV1({
        path: { workspace: workspace!.slug },
      }),
  });
};

export type { AgentBuilderSuggestToolsRequestDto, AgentBuilderToolPickDto };

export const AGENT_BUILDER_QUERY_KEY = "agent-builder" as const;
export const agentBuilderQueryKeys = {
  tools: (workspace: string, body: AgentBuilderSuggestToolsRequestDto) =>
    [AGENT_BUILDER_QUERY_KEY, "tools", workspace, body] as const,
};

/** The marketplace tools the AI picks for a new agent from what the shop uses. */
export const useSuggestTools = (
  workspace: string,
  body: AgentBuilderSuggestToolsRequestDto,
  options?: { enabled?: boolean },
) => {
  const { data, ...rest } = useQuery({
    queryKey: agentBuilderQueryKeys.tools(workspace, body),
    queryFn: () =>
      agentBuilderWorkspaceControllerSuggestToolsV1({
        path: { workspace },
        body,
        throwOnError: true,
      }),
    // The picks for one answer do not change while the builder is open.
    staleTime: Infinity,
    ...options,
  });
  const picks = data?.data?.data?.tools;
  return { ...rest, tools: picks ?? [] };
};
