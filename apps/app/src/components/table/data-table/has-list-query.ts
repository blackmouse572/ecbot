/**
 * Whether a list's query narrows it (a search or a filter). Paging and sorting
 * don't: a leftover `?page=2` on an empty list must still show the "create
 * your first" state, not "no results".
 */
export const hasListQuery = (queryObject: Record<string, unknown>) =>
  Object.entries(queryObject).some(
    ([key, value]) =>
      key !== "page" &&
      key !== "perPage" &&
      key !== "order" &&
      key !== "orderBy" &&
      key !== "orderDirection" &&
      !!value,
  );
