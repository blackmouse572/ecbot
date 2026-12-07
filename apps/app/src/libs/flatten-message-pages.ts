/**
 * A conversation's loaded messages, oldest first, from pages served newest
 * first (page 1 = newest 50). Numbered pages shift as messages arrive, so an
 * older page fetched later can repeat what a newer page holds: each id is
 * kept once, from the newest page that has it.
 */
export const flattenMessagePages = <T extends { id: string }>(
  pages: { data: T[] }[] | undefined,
): T[] => {
  const seen = new Set<string>();
  const newestFirst = (pages ?? []).map((page) =>
    page.data.filter((message) => {
      if (seen.has(message.id)) return false;
      seen.add(message.id);
      return true;
    }),
  );

  return newestFirst.reverse().flat();
};
