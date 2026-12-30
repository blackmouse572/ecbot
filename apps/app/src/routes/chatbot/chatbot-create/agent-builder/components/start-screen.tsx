import { useRouteModal } from "@/components/modals";
import type { AccountType } from "@/components/platform-icon/platform-icon";
import {
  isLearnRunOpen,
  useAccounts,
  useAgentLearnRun,
  useAgentLearnRuns,
  useCancelAgentLearn,
  useStartAgentLearn,
} from "@/hooks/api";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { EASE_OUT } from "@/libs/motion";
import { ROUTES } from "@/routes/constants";
import { toast } from "@medusajs/ui";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  useCallback,
  useEffect,
  useState,
  type FC,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { AgentBuilderController } from "../use-agent-builder";
import { markLearnRunOpened } from "../learn-steps";
import { Hero } from "./hero";
import { LearnPicker } from "./learn-picker";
import { LearnProgress } from "./learn-progress";

/** The channel types a learn run can read today. */
const LEARNABLE: AccountType[] = ["FACEBOOK_PAGE", "INSTAGRAM_PAGE"];

type RunSource = { name: string; platform: string };

/**
 * The builder before it has a profile: pick channels to learn from (L1),
 * the run working (L2), or the describe/template hero as the fallback.
 */
export const StartScreen: FC<{ builder: AgentBuilderController }> = ({
  builder,
}) => {
  const { t } = useTranslation();
  const { handleSuccess } = useRouteModal();
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();
  const [params, setParams] = useSearchParams();
  const { accounts, isLoading } = useAccounts({ perPage: 100 } as never);
  const learnable = (accounts ?? []).filter((a) => LEARNABLE.includes(a.type));
  // Only a channel a run can read is ticked or tagged as the open one.
  const fromId = params.get("accountId");
  const currentId = learnable.some((a) => a.id === fromId)
    ? (fromId ?? undefined)
    : undefined;
  const { runs, isLoading: runsLoading } = useAgentLearnRuns();
  const [describe, setDescribe] = useState(false);
  const [runId, setRunId] = useState<string | null>(params.get("learnRun"));
  // A run the owner left (failed, stopped or unreadable) is not reopened.
  const [left, setLeft] = useState<string | null>(null);
  const openRun = runs.find((r) => isLearnRunOpen(r) && r.id !== left);
  const activeId = runId ?? openRun?.id ?? null;
  const { run, isError: runError } = useAgentLearnRun(activeId);
  const start = useStartAgentLearn();
  const cancel = useCancelAgentLearn();

  const hasParam = params.has("learnRun");
  const clearParam = useCallback(() => {
    if (!hasParam) return;
    setParams(
      (p) => {
        p.delete("learnRun");
        return p;
      },
      { replace: true },
    );
  }, [hasParam, setParams]);
  const leaveRun = useCallback(() => {
    if (activeId) setLeft(activeId);
    setRunId(null);
    clearParam();
  }, [activeId, clearParam]);

  // Pin a reopened open run, so its failure stays on screen once the list
  // stops listing it.
  useEffect(() => {
    if (!runId && openRun) setRunId(openRun.id);
  }, [runId, openRun]);

  const { startFromLearnRun } = builder;
  useEffect(() => {
    if (runError) {
      toast.error(t("agentBuilder.learn.runLoadFailed"));
      leaveRun();
    } else if (run?.status === "DONE" && run.chatbotId) {
      // The builder already made an agent from this draft: open that agent,
      // not a second draft.
      markLearnRunOpened(run.id);
      navigate(`/${workspaceSlug}/${ROUTES.Chatbot}/${run.chatbotId}`, {
        replace: true,
      });
    } else if (run?.status === "DONE") {
      // Opened once: a restart from the thread comes back to the picker.
      markLearnRunOpened(run.id);
      leaveRun();
      startFromLearnRun(run);
    } else if (run?.status === "CANCELLED") {
      leaveRun();
    } else if (run?.status === "FAILED") {
      // The failure stays on screen; a restart does not reopen it.
      clearParam();
    }
  }, [
    run,
    runError,
    startFromLearnRun,
    leaveRun,
    clearParam,
    navigate,
    workspaceSlug,
    t,
  ]);

  const picked = (ids: string[]) =>
    learnable
      .filter((a) => ids.includes(a.id))
      .map((a) => ({ name: a.name, type: a.type }));

  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [pickedName, setPickedName] = useState("");
  const learn = (ids: string[], agentName: string) => {
    setPickedIds(ids);
    setPickedName(agentName);
    start.mutate(
      { accountIds: ids, agentName: agentName || undefined },
      {
        onSuccess: (created) => created && setRunId(created.id),
        onError: () => toast.error(t("agentBuilder.learn.startFailed")),
      },
    );
  };

  const reduceMotion = useReducedMotion();
  let key: string;
  let view: ReactNode;
  if (
    activeId &&
    !runError &&
    run?.status !== "CANCELLED" &&
    run?.status !== "DONE"
  ) {
    const read = ((run?.sources ?? []) as RunSource[]).map((s) => ({
      name: s.name,
      type: s.platform as AccountType,
    }));
    key = "progress";
    view = (
      <LearnProgress
        run={run}
        channels={
          read.length
            ? read
            : picked(pickedIds.length ? pickedIds : (run?.accountIds ?? []))
        }
        stopping={cancel.isPending}
        onStop={() =>
          run &&
          cancel.mutate(run.id, {
            onSuccess: leaveRun,
            onError: () => toast.error(t("agentBuilder.learn.stopFailed")),
          })
        }
        onClose={() => handleSuccess()}
        onRetry={() => {
          leaveRun();
          learn(run?.accountIds ?? pickedIds, run?.agentName ?? pickedName);
        }}
        onDescribe={() => {
          leaveRun();
          setDescribe(true);
        }}
      />
    );
  } else if (isLoading || runsLoading) {
    return null;
  } else if (describe || !learnable.length) {
    key = "hero";
    view = (
      <Hero
        loading={builder.starting}
        onDescribe={builder.startFromDescription}
        onTemplate={builder.startFromTemplate}
        onLearn={learnable.length ? () => setDescribe(false) : undefined}
      />
    );
  } else {
    key = "pick";
    view = (
      <LearnPicker
        accounts={learnable}
        currentId={currentId}
        ownChatbotId={builder.state.chatbotId}
        starting={start.isPending}
        onStart={learn}
        onDescribe={() => setDescribe(true)}
      />
    );
  }

  // Each step slides in from the right and the last one leaves to the left.
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={key}
        className="h-full"
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 16 }}
        animate={{ opacity: 1, x: 0 }}
        exit={
          reduceMotion
            ? { opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }
            : {
                opacity: 0,
                x: -16,
                transition: { duration: 0.12, ease: EASE_OUT },
              }
        }
        transition={{ duration: 0.22, ease: EASE_OUT }}
      >
        {view}
      </motion.div>
    </AnimatePresence>
  );
};
