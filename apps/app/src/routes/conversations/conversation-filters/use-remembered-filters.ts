import { useEffect, useRef } from "react";
import { useLocation, useParams } from "react-router-dom";

import { listSearch } from "../conversation-list/conversation-list-filters";

const storageKey = (workspaceSlug: string) =>
  `conversations.filters.${workspaceSlug}`;

const readStored = (key: string): string => {
  try {
    const raw = localStorage.getItem(key);
    const value = raw ? JSON.parse(raw) : "";
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
};

/** Hội thoại opens with the filters the member left last time, per workspace.
 * A URL that brings its own filters (Hôm nay's Chờ bạn link) wins, and becomes
 * the remembered pick. Returns the search to restore on this first visit, or
 * null once the URL holds the list's filters. */
export const useRememberedFilters = (): string | null => {
  const { workspaceSlug = "" } = useParams<{ workspaceSlug: string }>();
  const { search } = useLocation();
  const key = storageKey(workspaceSlug);
  const kept = listSearch(search);
  // Restore once per workspace visit: after that, an empty URL means the
  // member cleared every filter.
  const checkedRef = useRef<string | null>(null);

  let restore: string | null = null;
  if (checkedRef.current !== key) {
    const stored = readStored(key);
    if (!kept && stored) {
      const next = new URLSearchParams(search);
      for (const [name, value] of new URLSearchParams(stored)) {
        next.set(name, value);
      }
      restore = `?${next.toString()}`;
    }
  }

  useEffect(() => {
    if (restore !== null) return;
    checkedRef.current = key;
    try {
      localStorage.setItem(key, JSON.stringify(kept));
    } catch {
      /* ignore persistence failures */
    }
  }, [key, kept, restore]);

  return restore;
};
