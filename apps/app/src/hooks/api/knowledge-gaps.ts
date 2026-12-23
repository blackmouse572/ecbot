import { queryKeysFactory } from "@/libs/query-factory";
import {
  knowledgeGapWorkspaceControllerAnswerV1,
  knowledgeGapWorkspaceControllerDismissV1,
  knowledgeGapWorkspaceControllerListV1,
  type KnowledgeGapResponseDto,
} from "@repo/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { knowledgeBaseQueryKeys } from "./knowledge-base";
import { navCountQueryKeys } from "./nav-counts";
import { useWorkspace } from "./workspace";

export type { KnowledgeGapResponseDto };

export const KNOWLEDGE_GAP_QUERY_KEY = "knowledge-gaps" as const;
export const knowledgeGapQueryKeys = queryKeysFactory(KNOWLEDGE_GAP_QUERY_KEY);

/** The most a person works through in one sitting; the API caps a page at 100. */
const KNOWLEDGE_GAP_PAGE_SIZE = 100;

/**
 * Questions the bot could not answer, most asked first. With a conversation,
 * only the ones that chat asked (Hội thoại's Dạy bot card).
 */
export const useKnowledgeGaps = (
  conversation?: string,
  options?: { enabled?: boolean },
) => {
  const { workspace } = useWorkspace();
  const slug = workspace?.slug;

  return useQuery({
    queryKey: knowledgeGapQueryKeys.list({ workspace: slug, conversation }),
    enabled: !!slug && options?.enabled !== false,
    queryFn: () =>
      knowledgeGapWorkspaceControllerListV1({
        path: { workspace: slug! },
        query: { page: 1, perPage: KNOWLEDGE_GAP_PAGE_SIZE, conversation },
      }).then(
        // SAFETY: the paged envelope is untyped in the generated client; the
        // API serializes each row with KnowledgeGapResponseDto.
        (res) => (res.data?.data ?? []) as KnowledgeGapResponseDto[],
      ),
  });
};

const useKnowledgeGapMutation = (
  call: (workspace: string, gap: string, answer: string) => Promise<void>,
) => {
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ gap, answer = "" }: { gap: string; answer?: string }) =>
      call(workspace!.slug, gap, answer),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: knowledgeGapQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: navCountQueryKeys.all });
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
    },
  });
};

/** Adds the answer to the agent's "Câu hỏi thường gặp" knowledge item. */
export const useAnswerKnowledgeGap = () =>
  useKnowledgeGapMutation((workspace, gap, answer) =>
    knowledgeGapWorkspaceControllerAnswerV1({
      path: { workspace, gap },
      body: { answer },
      throwOnError: true,
    }).then(() => undefined),
  );

/** The question never shows again. */
export const useDismissKnowledgeGap = () =>
  useKnowledgeGapMutation((workspace, gap) =>
    knowledgeGapWorkspaceControllerDismissV1({
      path: { workspace, gap },
      throwOnError: true,
    }).then(() => undefined),
  );
