import { EASE_IN_OUT, EASE_OUT } from "@/libs/motion";
import type { ChatToolCall } from "@/types/chat-message";
import { IconCircleX, IconLoader2 } from "@tabler/icons-react";
import { clx } from "@medusajs/ui";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type FC, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BUILT_IN_TOOL_NAMES,
  CHAT_ACCORDION_DURATION,
  CHAT_SHIFT_DURATION,
  TOOL_STEP_ICONS,
  TRACE_ICON,
} from "./constants";
import { NumberFlow } from "./number-flow";
import { TextSwap } from "./text-swap";
import { ToolTraceDetail } from "./tool-trace-detail";
import { TOOL_TRACE_ROW, TOOL_TRACE_STEP } from "./tool-trace-classes";

// Under a second in ms ("274ms"), then seconds with one decimal ("28.7s").
const formatElapsed = (ms: number) =>
  ms < 1000 ? `${Math.round(ms)}ms` : `${(ms / 1000).toFixed(1)}s`;

// The test chat checks the tag but writes nothing (apps/ai apply_customer_tag).
const isTestOnly = (result: unknown) =>
  typeof result === "object" &&
  result !== null &&
  (result as { preview?: unknown }).preview === true;

type Props = {
  call: ChatToolCall;
  elapsedMs?: number;
};

/**
 * One tool call in the trace: "Calling lookup_order" with a spinner and a
 * live timer, then "Called lookup_order" with its time. A finished row opens
 * its arguments and result.
 */
export const ToolTraceStep: FC<Props> = ({ call, elapsedMs }) => {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const running = call.status === "running";
  const failed = call.status === "error";
  const kind = call.kind ?? "tool";
  const Icon = TOOL_STEP_ICONS[kind] ?? TOOL_STEP_ICONS.tool;

  // A built-in tool goes by what it does ("Schedule a follow-up"), which
  // reads on its own: no "Called" in front, only "Failed" when it failed.
  // A workspace tool keeps its own name even when it shares a built-in's.
  const builtIn =
    BUILT_IN_TOOL_NAMES.has(call.toolName) &&
    kind !== "http" &&
    kind !== "mcp" &&
    !(kind === "handoff" && !running);
  // The tag tools name their tag ("Add tag VIP").
  const builtInName = builtIn
    ? t(`chatbot.chat.trace.builtin.${call.toolName}`, {
        name: typeof call.args.name === "string" ? call.args.name : "",
      }).trim()
    : "";

  const verb = builtIn
    ? failed
      ? t("chatbot.chat.trace.failedStep")
      : ""
    : running
      ? kind === "skill"
        ? t("chatbot.chat.trace.loadingSkill")
        : t("chatbot.chat.trace.calling")
      : failed
        ? t("chatbot.chat.trace.failedStep")
        : kind === "skill"
          ? t("chatbot.chat.trace.loadedSkillStep")
          : kind === "handoff"
            ? isTestOnly(call.result)
              ? t("chatbot.chat.trace.handedOverTestStep")
              : t("chatbot.chat.trace.handedOverStep")
            : t("chatbot.chat.trace.called");
  const slug = typeof call.args.slug === "string" ? call.args.slug : undefined;
  // A handoff reads as a sentence on its own ("Handed over to staff").
  // HTTP tools go by their display name (the slug is internal), the same
  // name history has; an MCP call shows the action, tagged with its tool.
  const name = builtIn
    ? builtInName
    : kind === "skill" && slug
      ? slug
      : kind === "handoff" && !running
        ? ""
        : kind === "http" && call.label
          ? call.label
          : call.toolName;
  const tag =
    kind === "http" || !call.label
      ? t(`chatbot.chat.trace.kind.${kind}`)
      : call.label;

  return (
    <div className={TOOL_TRACE_STEP}>
      <button
        type="button"
        disabled={running}
        aria-expanded={open}
        aria-controls={open ? detailId : undefined}
        onClick={() => setOpen((o) => !o)}
        className={clx(
          TOOL_TRACE_ROW,
          "group/step cursor-pointer disabled:cursor-default",
        )}
      >
        <span
          className={clx(
            "bg-ui-bg-base relative z-10 grid size-5 shrink-0 place-items-center rounded-full",
            failed ? "text-ui-fg-error" : "text-ui-fg-muted",
          )}
        >
          {running ? (
            <IconLoader2
              {...TRACE_ICON}
              className="animate-[spin_1.2s_linear_infinite] motion-reduce:animate-none"
            />
          ) : failed ? (
            <IconCircleX
              {...TRACE_ICON}
              className="starting:scale-90 starting:opacity-0 transition-[opacity,scale] duration-270 ease-out"
            />
          ) : (
            <Icon
              {...TRACE_ICON}
              className="starting:scale-90 starting:opacity-0 transition-[opacity,scale] duration-270 ease-out"
            />
          )}
        </span>
        <span className="flex min-w-0 items-baseline gap-1">
          {verb && (
            // A verb with no name after it is a whole sentence ("Handed over
            // to staff (test only...)"): it wraps instead of running under
            // the kind tag.
            <TextSwap
              text={verb}
              wrap={!name}
              className={clx(name && "shrink-0", failed && "text-ui-fg-error")}
            />
          )}{" "}
          {name && (
            <motion.code
              layout={reduce ? false : "position"}
              transition={{
                duration: CHAT_SHIFT_DURATION,
                ease: EASE_IN_OUT,
              }}
              className="text-ui-fg-base min-w-0 truncate font-sans"
            >
              {name}
            </motion.code>
          )}
        </span>{" "}
        <span className="bg-ui-bg-component txt-compact-xsmall text-ui-fg-subtle ml-auto max-w-[40%] shrink-0 truncate rounded-md px-2 py-px">
          {tag}
        </span>{" "}
        {elapsedMs !== undefined && (
          <NumberFlow
            value={formatElapsed(elapsedMs)}
            className={clx(
              "txt-compact-xsmall min-w-[42px] shrink-0 justify-end tabular-nums",
              failed ? "text-ui-fg-error" : "text-ui-fg-muted",
            )}
          />
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && !running && (
          <motion.div
            key="detail"
            className="ml-[30px] overflow-hidden px-[3px]"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{
              duration: reduce ? 0 : CHAT_ACCORDION_DURATION,
              ease: EASE_OUT,
            }}
          >
            <ToolTraceDetail call={call} id={detailId} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
