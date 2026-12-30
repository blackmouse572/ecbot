import {
  agentLearnWorkspaceControllerCancelV1,
  agentLearnWorkspaceControllerGetV1,
  agentLearnWorkspaceControllerLinkChatbotV1,
  agentLearnWorkspaceControllerListV1,
  agentLearnWorkspaceControllerStartV1,
  type AgentLearnRunResponseDto,
  type AgentLearnStartRequestDto,
} from "@repo/client";
import { queryKeysFactory } from "@/libs/query-factory";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useWorkspace } from "./workspace";

export type { AgentLearnRunResponseDto, AgentLearnStartRequestDto };

export const AGENT_LEARN_QUERY_KEY = "agent-learn" as const;
export const agentLearnQueryKeys = queryKeysFactory(AGENT_LEARN_QUERY_KEY);

/** How often an open run is asked for its step. */
const POLL_MS = 3000;

export const isLearnRunOpen = (run?: AgentLearnRunResponseDto | null) =>
  run?.status === "QUEUED" || run?.status === "RUNNING";

const unwrap = (res: unknown) =>
  (res as { data?: { data?: AgentLearnRunResponseDto } }).data?.data;

/** Starts learning from the picked channels; the run works in the background. */
export const useStartAgentLearn = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: AgentLearnStartRequestDto) =>
      agentLearnWorkspaceControllerStartV1({
        path: { workspace: workspace!.slug },
        body,
        throwOnError: true,
      }).then(unwrap),
    onSuccess: (run) => {
      if (run)
        queryClient.setQueryData(agentLearnQueryKeys.detail(run.id), run);
      queryClient.invalidateQueries({ queryKey: agentLearnQueryKeys.lists() });
    },
  });
};

/** One run, asked again every few seconds while it still works. */
export const useAgentLearnRun = (id: string | null) => {
  const { workspace } = useWorkspace();
  const { data, ...rest } = useQuery({
    queryKey: agentLearnQueryKeys.detail(id ?? ""),
    queryFn: () =>
      agentLearnWorkspaceControllerGetV1({
        path: { workspace: workspace!.slug, learnRunId: id! },
        throwOnError: true,
      }).then(unwrap),
    enabled: !!id,
    refetchInterval: (query) =>
      isLearnRunOpen(query.state.data) ? POLL_MS : false,
  });
  return { ...rest, run: data ?? null };
};

/** The workspace's open and recent runs (the agent list shows them). */
export const useAgentLearnRuns = (options?: { enabled?: boolean }) => {
  const { workspace } = useWorkspace();
  const { data, ...rest } = useQuery({
    queryKey: agentLearnQueryKeys.list(),
    queryFn: () =>
      agentLearnWorkspaceControllerListV1({
        path: { workspace: workspace!.slug },
        throwOnError: true,
      }).then((res) => res.data?.data ?? []),
    refetchInterval: (query) =>
      query.state.data?.some(isLearnRunOpen) ? POLL_MS : false,
    ...options,
  });
  return { ...rest, runs: data ?? [] };
};

/** Stops a run; nothing it read is kept. */
export const useCancelAgentLearn = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      agentLearnWorkspaceControllerCancelV1({
        path: { workspace: workspace!.slug, learnRunId: id },
        throwOnError: true,
      }).then(unwrap),
    onSuccess: (run) => {
      if (run)
        queryClient.setQueryData(agentLearnQueryKeys.detail(run.id), run);
      queryClient.invalidateQueries({ queryKey: agentLearnQueryKeys.lists() });
    },
  });
};

/**
 * Saves the agent the builder made from a run's draft, so opening the run
 * again opens that agent. A failure only means the bell opens a new draft.
 */
export const useLinkLearnRunChatbot = () => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, chatbotId }: { id: string; chatbotId: string }) =>
      agentLearnWorkspaceControllerLinkChatbotV1({
        path: { workspace: workspace!.slug, learnRunId: id },
        body: { chatbotId },
        throwOnError: true,
      }).then(unwrap),
    onSuccess: (run) => {
      if (run)
        queryClient.setQueryData(agentLearnQueryKeys.detail(run.id), run);
      queryClient.invalidateQueries({ queryKey: agentLearnQueryKeys.lists() });
    },
  });
};
