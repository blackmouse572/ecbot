import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const failed = vi.hoisted(() => ({ status: "" }));
const boom = new Error("count failed");

vi.mock("@/hooks/api/knowledge-base", () => ({
  useKnowledgeItems: (_id: string, query: { status?: string }) =>
    query.status === failed.status
      ? {
          count: undefined,
          items: undefined,
          isLoading: false,
          isError: true,
          error: boom,
        }
      : { count: 4, items: [], isLoading: false, isError: false, error: null },
}));

import { useKnowledgeCounts } from "./use-knowledge-counts";

// Review on #928: a failed count read as zero (no attention card, wrong
// totals, or an empty page when the total failed).
describe("useKnowledgeCounts", () => {
  it.each(["FAILED", "COMPLETED"])(
    "hands back the error when the %s count fails",
    (status) => {
      failed.status = status;

      const { result } = renderHook(() => useKnowledgeCounts("kb-1"));

      expect(result.current.error).toBe(boom);
    },
  );

  it("has no error when every count loads", () => {
    failed.status = "none";

    const { result } = renderHook(() => useKnowledgeCounts("kb-1"));

    expect(result.current.error).toBeUndefined();
    expect(result.current.counts.total).toBe(4);
  });
});
