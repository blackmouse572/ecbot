import { PlatformIconStack } from "@/components/platform-icon/platform-icon-stack";
import type { AccountType } from "@/components/platform-icon/platform-icon";
import type { AgentLearnRunResponseDto } from "@/hooks/api";
import { EASE_OUT } from "@/libs/motion";
import { Alert, Button, Heading, Text, clx } from "@medusajs/ui";
import { ScrollArea } from "@repo/ui/components";
import { IconCircleCheckFilled, IconLoader2 } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Step = NonNullable<AgentLearnRunResponseDto["step"]>;

/** The rows the owner sees; the careful second pass shows as checking. */
const ROWS = ["read", "choose", "extract", "check", "write"] as const;
const ROW_OF: Record<Step, (typeof ROWS)[number]> = {
  read: "read",
  choose: "choose",
  extract: "extract",
  check: "check",
  escalate: "check",
  write: "write",
};

type Props = {
  run: AgentLearnRunResponseDto | null;
  /** Channels picked on L1, shown until the run reports what it read. */
  channels: { name: string; type: AccountType }[];
  stopping: boolean;
  onStop: () => void;
  onClose: () => void;
  onRetry: () => void;
  onDescribe: () => void;
};

/** L2: a learn run working in the background, step by step. */
export const LearnProgress: FC<Props> = ({
  run,
  channels,
  stopping,
  onStop,
  onClose,
  onRetry,
  onDescribe,
}) => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const current = run?.step ? ROWS.indexOf(ROW_OF[run.step]) : 0;
  const failed = run?.status === "FAILED";
  const name =
    channels.length === 1
      ? channels[0].name
      : channels[0]?.name || t("agentBuilder.learn.learningShop");

  return (
    <ScrollArea
      className="h-full min-h-0 flex-1"
      viewportClassName="[&>div]:!h-full"
    >
      <div className="flex min-h-full flex-col items-center justify-center p-4 md:p-8">
        <div className="flex w-full max-w-[520px] flex-col items-center gap-6">
          {channels.length > 0 && (
            <PlatformIconStack types={channels.map((c) => c.type)} />
          )}
          <Heading level="h1" className="animate-text-rise text-center">
            {t("agentBuilder.learn.learningTitle", { name })}
          </Heading>

          <ol className="bg-ui-bg-base shadow-elevation-card-rest flex w-full flex-col gap-4 rounded-lg p-5">
            {ROWS.map((row, i) => {
              const done = !failed && i < current;
              const active = !failed && i === current;
              return (
                <li key={row} className="flex items-start gap-3">
                  <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
                    <AnimatePresence initial={false} mode="popLayout">
                      {done ? (
                        <motion.span
                          key="done"
                          initial={
                            reduceMotion
                              ? { opacity: 0 }
                              : { opacity: 0, scale: 0.6 }
                          }
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.2, ease: EASE_OUT }}
                          className="text-ui-tag-green-icon"
                        >
                          <IconCircleCheckFilled size={20} />
                        </motion.span>
                      ) : active ? (
                        <motion.span
                          key="active"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.15, ease: EASE_OUT }}
                          className="text-ui-fg-interactive"
                        >
                          <IconLoader2
                            size={20}
                            className="animate-spin motion-reduce:animate-none"
                          />
                        </motion.span>
                      ) : (
                        <span className="border-ui-border-strong size-4 rounded-full border border-dashed" />
                      )}
                    </AnimatePresence>
                  </span>
                  <span className="flex flex-col">
                    <Text
                      weight={active ? "plus" : "regular"}
                      className={clx(
                        "transition-colors duration-200",
                        !done && !active && "text-ui-fg-subtle",
                      )}
                    >
                      {t(`agentBuilder.learn.steps.${row}`)}
                    </Text>
                    {row === "read" && (active || done) && (
                      <Text size="small" className="text-ui-fg-subtle">
                        {t("agentBuilder.learn.steps.readHint")}
                      </Text>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>

          {failed ? (
            <div className="animate-reveal flex w-full flex-col gap-3">
              <Alert variant="error">
                {t(`agentBuilder.learn.failed.${run?.error ?? "AI_FAILED"}`)}
              </Alert>
              <div className="flex justify-center gap-2">
                <Button variant="secondary" size="small" onClick={onDescribe}>
                  {t("agentBuilder.learn.describeInstead")}
                </Button>
                {run?.error !== "NO_TOKENS" && (
                  <Button size="small" onClick={onRetry}>
                    {t("agentBuilder.learn.retry")}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 text-center">
              <Text size="small" className="text-ui-fg-subtle max-w-[420px]">
                {t("agentBuilder.learn.waitHint")}
              </Text>
              <div className="flex gap-2">
                <Button
                  variant="transparent"
                  size="small"
                  isLoading={stopping}
                  disabled={!run}
                  onClick={onStop}
                >
                  {t("agentBuilder.learn.stop")}
                </Button>
                <Button variant="secondary" size="small" onClick={onClose}>
                  {t("agentBuilder.learn.closeNotify")}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ScrollArea>
  );
};
