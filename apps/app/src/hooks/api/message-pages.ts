import type { MessageGetResponseDto } from "@repo/client";
import type { InfiniteData } from "@tanstack/react-query";

/** One page of a conversation's messages: page 1 is the newest, each page
 *  in chronological order. */
export type MessagePage = {
  data: MessageGetResponseDto[];
  page: number;
  total: number;
};

const isPendingSend = (m: MessageGetResponseDto) => m.id.startsWith("tmp-");

/**
 * Puts a fresh newest page in place of the cached one without refetching the
 * older pages. The messages that slid off the fresh page stay at its head,
 * so none goes missing between page 1 and page 2, and sends still on their
 * way stay at the end. When the fresh page shares nothing with the cached
 * one (many messages arrived at once), the older pages may have a gap, so
 * they are dropped and load again on scroll.
 */
export const mergeNewestPage = (
  cached: InfiniteData<MessagePage> | undefined,
  fresh: MessagePage,
): InfiniteData<MessagePage> => {
  const [head, ...older] = cached?.pages ?? [];
  if (!head) return { pages: [fresh], pageParams: [1] };

  const freshIds = new Set(fresh.data.map((m) => m.id));
  const overlap = head.data.findIndex((m) => freshIds.has(m.id));
  const pending = head.data.filter(
    (m) => isPendingSend(m) && !freshIds.has(m.id),
  );

  if (
    overlap === -1 &&
    fresh.data.length > 0 &&
    head.data.some((m) => !isPendingSend(m))
  ) {
    return {
      pages: [{ ...fresh, data: [...fresh.data, ...pending] }],
      pageParams: [1],
    };
  }

  const slid = head.data
    .slice(0, Math.max(overlap, 0))
    .filter((m) => !isPendingSend(m));

  return {
    ...cached!,
    pages: [{ ...fresh, data: [...slid, ...fresh.data, ...pending] }, ...older],
  };
};

/**
 * All loaded messages, oldest first. Numbered pages shift as messages
 * arrive, so an older page can repeat a message a newer page holds: each id
 * is kept once, from the newest page that has it.
 */
export const flattenMessagePages = (pages: MessagePage[] | undefined) => {
  const seen = new Set<string>();
  const newestFirst = (pages ?? []).map((page) =>
    page.data.filter((m) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    }),
  );
  return newestFirst.reverse().flat();
};
