import { PlatformIconStack } from "@/components/platform-icon/platform-icon-stack";
import type { AccountType } from "@/components/platform-icon/platform-icon";
import {
  isLearnRunOpen,
  useAgentLearnRuns,
  type AgentLearnRunResponseDto,
} from "@/hooks/api";
import { useDate } from "@/hooks/use-date";
import { EASE_OUT } from "@/libs/motion";
import {
  LEARN_ROWS,
  learnRowIndex,
  openedLearnRuns,
} from "@/routes/chatbot/chatbot-create/agent-builder/learn-steps";
import { Button, StatusBadge, Text } from "@medusajs/ui";
import { IconSparkles } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/** A finished draft shows on the list for this long, or until it is opened. */
const DONE_SHOWN_MS = 60 * 60 * 1000;

type RunSource = { name: string; platform: string };

// The API sends ISO strings; the generated type is looser, so check it.
const finishedAt = (run: AgentLearnRunResponseDto) => {
  const raw: unknown = run.finishedAt ?? run.createdAt;
  const time = typeof raw === "string" ? new Date(raw).getTime() : NaN;
  return Number.isNaN(time) ? Date.now() : time;
};

/**
 * L2b: an agent still learning in the background (or a draft that just
 * finished) on the agent list, linking back to its live progress.
 */
export const LearnRunCards: FC = () => {
  const { runs } = useAgentLearnRuns();
  const reduceMotion = useReducedMotion();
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

  if (!shown.length) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <AnimatePresence initial={false}>
        {shown.map((run) => (
          <motion.div
            key={run.id}
            layout={!reduceMotion}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
          >
            <LearnRunCard run={run} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

const LearnRunCard: FC<{ run: AgentLearnRunResponseDto }> = ({ run }) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const sources = (run.sources ?? []) as RunSource[];
  const name = sources[0]?.name || t("agentBuilder.learn.newAgent");
  const done = run.status === "DONE";
  const row = learnRowIndex(run.step);
  const to = `create?learnRun=${run.id}`;

  return (
    <article className="bg-ui-bg-base shadow-elevation-card-rest flex h-full flex-col rounded-lg">
      <div className="flex flex-1 flex-col gap-y-4 p-4">
        <div className="flex min-w-0 items-center gap-x-2">
          <span className="bg-ui-tag-purple-bg text-ui-tag-purple-icon flex size-8 shrink-0 items-center justify-center rounded-md">
            <IconSparkles size={16} />
          </span>
          <Text weight="plus" className="truncate">
            {name}
          </Text>
          <StatusBadge
            color={done ? "orange" : "blue"}
            className="ml-auto shrink-0"
          >
            {t(
              done
                ? "agentBuilder.learn.cardDraft"
                : "agentBuilder.learn.cardLearning",
            )}
          </StatusBadge>
        </div>
        {done ? (
          <Text size="small" className="text-ui-fg-subtle animate-reveal">
            {t("agentBuilder.learn.cardDone")}
          </Text>
        ) : (
          <div className="flex flex-col gap-2">
            <Text size="small">
              {t("agentBuilder.learn.cardStep", {
                n: row + 1,
                total: LEARN_ROWS.length,
                step: t(`agentBuilder.learn.steps.${LEARN_ROWS[row]}`),
              })}
            </Text>
            <div
              role="progressbar"
              aria-label={t("agentBuilder.learn.cardLearning")}
              aria-valuemin={0}
              aria-valuemax={LEARN_ROWS.length}
              aria-valuenow={row + 1}
              className="bg-ui-border-base h-1.5 overflow-hidden rounded-full"
            >
              <span
                className="bg-ui-fg-interactive block h-full rounded-full transition-[width] duration-500 ease-out"
                style={{ width: `${((row + 1) / LEARN_ROWS.length) * 100}%` }}
              />
            </div>
          </div>
        )}
        {sources.length > 0 && (
          <div className="flex items-center gap-2">
            <PlatformIconStack
              types={sources.map((s) => s.platform as AccountType)}
            />
            <Text size="xsmall" className="text-ui-fg-muted truncate">
              {sources.map((s) => s.name).join(", ")}
            </Text>
          </div>
        )}
      </div>
      <footer className="border-ui-border-base flex items-center justify-between gap-x-2 border-t px-4 py-3">
        <Text size="small" className="text-ui-fg-subtle truncate">
          {done
            ? t("agentBuilder.learn.cardFinishedAt", {
                time: formatDate(new Date(finishedAt(run)), "HH:mm"),
              })
            : t("agentBuilder.learn.cardElsewhere")}
        </Text>
        <Button size="small" variant={done ? "primary" : "secondary"} asChild>
          <Link to={to}>
            {t(
              done
                ? "agentBuilder.learn.viewDraft"
                : "agentBuilder.learn.viewProgress",
            )}
          </Link>
        </Button>
      </footer>
    </article>
  );
};
