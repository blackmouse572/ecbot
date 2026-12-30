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
import { LEARN_ROWS, learnRowIndex } from "../learn-steps";
import { useStepClock } from "../use-step-clock";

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

/** One channel as the run read it (`sources` in the run response). */
type ReadSource = {
  accountId: string;
  name: string;
  chats: number;
  failed?: boolean;
};

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** L2: a learn run working in the background, as a trail of steps. */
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
  const current = learnRowIndex(run?.step);
  const failed = run?.status === "FAILED";
  const { took, elapsed } = useStepClock(failed ? -1 : current);
  const read = (run?.sources ?? []) as ReadSource[];
  const name =
    channels.length === 1
      ? channels[0].name
      : channels[0]?.name || t("agentBuilder.learn.learningShop");
  // The trail is green up to the step working now.
  const filled = failed ? 0 : current / (LEARN_ROWS.length - 1);

  return (
    <ScrollArea
      className="h-full min-h-0 flex-1"
      viewportClassName="[&>div]:!h-full"
    >
      <div className="flex min-h-full flex-col items-center justify-center p-4 md:p-8">
        <div className="flex w-full max-w-[520px] flex-col items-center gap-6">
          <Heading level="h1" className="animate-text-rise text-center">
            {t("agentBuilder.learn.learningTitle", { name })}
          </Heading>

          <div className="bg-ui-bg-base shadow-elevation-card-rest flex w-full flex-col gap-4 rounded-lg p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {channels.length > 0 && (
                  <PlatformIconStack types={channels.map((c) => c.type)} />
                )}
                <Text weight="plus">{t("agentBuilder.learn.trailTitle")}</Text>
              </div>
              <Text size="small" className="text-ui-fg-subtle tabular-nums">
                {Math.min(current + 1, LEARN_ROWS.length)}/{LEARN_ROWS.length}
              </Text>
            </div>

            <ol className="relative flex flex-col gap-4">
              {/* One continuous line behind the dots, green as it fills. */}
              <span
                aria-hidden
                className="bg-ui-border-base absolute top-2.5 bottom-2.5 left-[9px] w-0.5 rounded-full"
              >
                <span
                  className="bg-ui-tag-green-icon absolute inset-x-0 top-0 rounded-full transition-[height] duration-500 ease-out motion-reduce:transition-none"
                  style={{ height: `${filled * 100}%` }}
                />
              </span>
              {LEARN_ROWS.map((row, i) => {
                const done = !failed && i < current;
                const active = !failed && i === current;
                const time = done ? took[i] : active ? elapsed : undefined;
                return (
                  <li key={row} className="relative flex flex-col gap-2">
                    <div className="flex items-start gap-3">
                      <span className="bg-ui-bg-base relative mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full">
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
                            <span className="border-ui-border-strong bg-ui-bg-base size-4 rounded-full border border-dashed" />
                          )}
                        </AnimatePresence>
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <Text
                          weight={active ? "plus" : "regular"}
                          className={clx(
                            "transition-colors duration-200",
                            active && !reduceMotion && "shimmer",
                            !done && !active && "text-ui-fg-muted",
                          )}
                        >
                          {t(`agentBuilder.learn.steps.${row}`)}
                        </Text>
                        {row === "read" && active && (
                          <Text size="small" className="text-ui-fg-subtle">
                            {t("agentBuilder.learn.steps.readHint")}
                          </Text>
                        )}
                      </span>
                      {time !== undefined && (
                        <Text
                          size="small"
                          className={clx(
                            "shrink-0 tabular-nums",
                            done ? "text-ui-fg-subtle" : "text-ui-fg-base",
                          )}
                        >
                          {done
                            ? t("agentBuilder.learn.seconds", {
                                count: Math.max(1, Math.round(time / 1000)),
                              })
                            : clock(time)}
                        </Text>
                      )}
                    </div>
                    {/* What each channel gave branches off the read step. */}
                    {row === "read" && done && read.length > 0 && (
                      <ul className="flex flex-col gap-1.5 pl-[10px]">
                        {read.map((s, j) => (
                          <li
                            key={s.accountId}
                            className="animate-reveal relative flex items-center gap-2 pl-6"
                            style={{ animationDelay: `${j * 40}ms` }}
                          >
                            <svg
                              aria-hidden
                              width="18"
                              height="20"
                              viewBox="0 0 18 20"
                              className="text-ui-tag-green-icon absolute -top-2.5 left-0"
                              fill="none"
                            >
                              <path
                                d="M0 0 C0 10 4 15 14 15"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                              />
                            </svg>
                            <span
                              className={clx(
                                "size-2 shrink-0 rounded-full",
                                s.failed
                                  ? "bg-ui-tag-orange-icon"
                                  : "bg-ui-tag-green-icon",
                              )}
                            />
                            <Text
                              size="small"
                              className="text-ui-fg-subtle truncate"
                            >
                              {s.failed
                                ? t("agentBuilder.learn.readSourceFailed", {
                                    name: s.name,
                                  })
                                : t("agentBuilder.learn.readSource", {
                                    name: s.name,
                                    count: s.chats,
                                  })}
                            </Text>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>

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
