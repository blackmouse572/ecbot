import { useKnowledgeItems } from "@/hooks/api/knowledge-base";

export type KnowledgeCounts = {
  total: number;
  done: number;
  processing: number;
  failed: number;
};

/** The attention card shows this many failed items before "Xem tất cả". */
export const FAILED_SHOWN = 3;

/**
 * The header's numbers from the list API itself: one small page per status
 * (its total is the count), and the first failed items for the attention card.
 */
export const useKnowledgeCounts = (knowledgeBaseId: string | undefined) => {
  const id = knowledgeBaseId ?? "";
  const enabled = { enabled: !!knowledgeBaseId };
  const all = useKnowledgeItems(id, { perPage: 1 }, enabled);
  const done = useKnowledgeItems(
    id,
    { perPage: 1, status: "COMPLETED" } as A,
    enabled,
  );
  const processing = useKnowledgeItems(
    id,
    { perPage: 1, status: "PROCESSING" } as A,
    enabled,
  );
  const failed = useKnowledgeItems(
    id,
    {
      perPage: FAILED_SHOWN,
      status: "FAILED",
      orderBy: "updatedAt",
      orderDirection: "DESC",
    } as A,
    enabled,
  );

  const queries = [all, done, processing, failed];

  return {
    isLoading: queries.some((q) => q.isLoading),
    // A failed count would read as zero (no attention card, wrong totals).
    error: queries.find((q) => q.isError)?.error,
    counts: {
      total: all.count,
      done: done.count,
      processing: processing.count,
      failed: failed.count,
    } satisfies KnowledgeCounts,
    failedItems: failed.items ?? [],
  };
};
