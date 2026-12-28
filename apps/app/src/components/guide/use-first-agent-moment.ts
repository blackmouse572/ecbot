import { useWorkspace } from "@/hooks/api/workspace";
import { useCallback, useEffect, useState } from "react";
import { GUIDE_STORAGE_PREFIX } from "./constants";
import { findFirstAgentStep } from "./tour-targets";

const DONE = "done";
// The checklist loads its own counts, so its rows may arrive a moment after
// ours. Past this, the moment gives up for this visit without being marked.
const TARGET_WAIT_MS = 3000;
const TARGET_POLL_MS = 100;

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the card may show again next visit.
  }
};

export type FirstAgentMomentState = "off" | "waiting" | "open";

/**
 * The card that points a new workspace at "Tạo agent đầu tiên" on the
 * dashboard. It shows while the workspace has no agent at all (`count` 0)
 * until it is closed once, any way. `count` is undefined while loading.
 */
export function useFirstAgentMoment(
  count: number | undefined,
  onDashboard: boolean,
) {
  const { workspace } = useWorkspace();
  const key = workspace
    ? `${GUIDE_STORAGE_PREFIX}.firstAgent.${workspace.id}`
    : undefined;
  const [openedKey, setOpenedKey] = useState<string>();
  const [gaveUpKey, setGaveUpKey] = useState<string>();

  const eligible = !!key && count === 0 && onDashboard && read(key) !== DONE;

  useEffect(() => {
    if (!eligible || !key || gaveUpKey === key || openedKey === key) return;
    const startedAt = Date.now();
    let wait: ReturnType<typeof setTimeout> | undefined;

    const poll = () => {
      if (findFirstAgentStep()) return setOpenedKey(key);
      if (Date.now() - startedAt > TARGET_WAIT_MS) return setGaveUpKey(key);
      wait = setTimeout(poll, TARGET_POLL_MS);
    };
    poll();

    return () => clearTimeout(wait);
  }, [eligible, key, gaveUpKey, openedKey]);

  const close = useCallback(() => {
    if (key) write(key, DONE);
    setOpenedKey(undefined);
  }, [key]);

  let state: FirstAgentMomentState = "off";
  if (eligible && openedKey === key) state = "open";
  else if (eligible && gaveUpKey !== key) state = "waiting";

  return [state, close] as const;
}
