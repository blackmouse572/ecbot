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
import { toast } from "@medusajs/ui";
import { useEffect, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import type { AgentBuilderController } from "../use-agent-builder";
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
  const [params, setParams] = useSearchParams();
  const currentId = params.get("accountId") || undefined;
  const { accounts, isLoading } = useAccounts({ perPage: 100 } as never);
  const learnable = (accounts ?? []).filter((a) => LEARNABLE.includes(a.type));
  const { runs } = useAgentLearnRuns();
  const openRun = runs.find(isLearnRunOpen);
  const [describe, setDescribe] = useState(false);
  const [runId, setRunId] = useState<string | null>(params.get("learnRun"));
  const activeId = runId ?? openRun?.id ?? null;
  const { run } = useAgentLearnRun(activeId);
  const start = useStartAgentLearn();
  const cancel = useCancelAgentLearn();

  const { startFromLearnRun } = builder;
  useEffect(() => {
    if (run?.status === "DONE") {
      // Opened once: a restart from the thread comes back to the picker.
      setParams(
        (p) => {
          p.delete("learnRun");
          return p;
        },
        { replace: true },
      );
      setRunId(null);
      startFromLearnRun(run);
    } else if (run?.status === "CANCELLED") {
      setRunId(null);
    }
  }, [run, startFromLearnRun, setParams]);

  const picked = (ids: string[]) =>
    learnable
      .filter((a) => ids.includes(a.id))
      .map((a) => ({ name: a.name, type: a.type }));

  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const learn = (ids: string[]) => {
    setPickedIds(ids);
    start.mutate(
      ids.length ? { accountIds: ids } : { fromAccountId: currentId },
      {
        onSuccess: (created) => created && setRunId(created.id),
        onError: () => toast.error(t("agentBuilder.learn.startFailed")),
      },
    );
  };

  if (activeId && run?.status !== "CANCELLED" && run?.status !== "DONE") {
    const read = ((run?.sources ?? []) as RunSource[]).map((s) => ({
      name: s.name,
      type: s.platform as AccountType,
    }));
    return (
      <LearnProgress
        run={run}
        channels={
          read.length
            ? read
            : picked(pickedIds.length ? pickedIds : (run?.accountIds ?? []))
        }
        stopping={cancel.isPending}
        onStop={() => run && cancel.mutate(run.id)}
        onClose={() => handleSuccess()}
        onRetry={() => {
          setRunId(null);
          learn(run?.accountIds ?? pickedIds);
        }}
        onDescribe={() => {
          setRunId(null);
          setDescribe(true);
        }}
      />
    );
  }

  if (isLoading) return null;

  if (describe || !learnable.length) {
    return (
      <Hero
        loading={builder.starting}
        onDescribe={builder.startFromDescription}
        onTemplate={builder.startFromTemplate}
        onLearn={learnable.length ? () => setDescribe(false) : undefined}
      />
    );
  }

  return (
    <LearnPicker
      accounts={learnable}
      currentId={currentId}
      starting={start.isPending}
      onStart={learn}
      onDescribe={() => setDescribe(true)}
    />
  );
};
