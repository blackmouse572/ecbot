import {
  isLearnRunOpen,
  useAgentLearnRuns,
  type AgentLearnRunResponseDto,
} from "@/hooks/api";
import { openedLearnRuns } from "@/routes/chatbot/chatbot-create/agent-builder/learn-steps";
import { useEffect, useMemo, useState } from "react";

/** A finished draft shows on the list for this long, or until it is opened. */
const DONE_SHOWN_MS = 60 * 60 * 1000;

// The API sends ISO strings; the generated type is looser, so check it.
export const finishedAt = (run: AgentLearnRunResponseDto) => {
  const raw: unknown = run.finishedAt ?? run.createdAt;
  const time = typeof raw === "string" ? new Date(raw).getTime() : NaN;
  return Number.isNaN(time) ? Date.now() : time;
};

/** Learn runs the agent list shows: open ones and drafts not opened yet. */
export const useShownLearnRuns = (): AgentLearnRunResponseDto[] => {
  const { runs } = useAgentLearnRuns();
  // Polling stops once no run is open, so a tick hides a draft card when
  // its hour is up.
  const [now, setNow] = useState(() => Date.now());
  const shown = useMemo(() => {
    const opened = openedLearnRuns();
    return runs.filter(
      (r) =>
        isLearnRunOpen(r) ||
        (r.status === "DONE" &&
          !opened.includes(r.id) &&
          now - finishedAt(r) < DONE_SHOWN_MS),
    );
  }, [runs, now]);
  const nextExpiry = Math.min(
    ...shown
      .filter((r) => r.status === "DONE")
      .map((r) => finishedAt(r) + DONE_SHOWN_MS),
  );
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const id = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, nextExpiry - Date.now()) + 50,
    );
    return () => clearTimeout(id);
  }, [nextExpiry]);

  return shown;
};
