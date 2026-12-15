import { useEffect, useRef } from "react";

/**
 * Tells which items arrived after a list first loaded, so only those are
 * tinted: not the ones there when the panel opened (even if the query
 * answered after it mounted), and not one put back after a failed removal.
 * Pass the item keys once the list has loaded, `undefined` while it loads.
 */
export const useNewItems = (keys: string[] | undefined) => {
  // Every key shown since the first load; null until it loads.
  const seen = useRef<ReadonlySet<string> | null>(null);
  // This render's view: the effect below replaces the set, never edits it.
  const known = seen.current;

  useEffect(() => {
    if (keys) seen.current = new Set([...(seen.current ?? []), ...keys]);
  }, [keys]);

  return (key: string) => known !== null && !known.has(key);
};
