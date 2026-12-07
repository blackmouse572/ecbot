import type { ToolRunResponseDto } from "@/hooks/api/tools";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ChevronDown } from "@medusajs/icons";
import { Button, StatusBadge, Text } from "@medusajs/ui";
import { Accordion } from "radix-ui";
import { useEffect, useRef, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { toolRunSeconds } from "./tool-run-text";
import { ToolRunValue } from "./tool-run-value";

const STATUS = {
  SUCCESS: { color: "green", label: "success" },
  ERROR: { color: "red", label: "error" },
  TIMEOUT: { color: "orange", label: "timeout" },
} as const;

type Props = {
  run: ToolRunResponseDto;
  /** The row's name: the tool on an agent's list, the agent on a tool's. */
  title: ReactNode;
  /** Scrolls this row into view once, when the drawer opens on it. */
  focused?: boolean;
};

/** One run: a row that opens to what the bot sent, what came back and why
 * it failed. */
export const ToolRunItem: FC<Props> = ({ run, title, focused }) => {
  const { t, i18n } = useTranslation();
  const { getFullDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const ref = useRef<HTMLDivElement>(null);
  const status = STATUS[run.status];

  useEffect(() => {
    if (focused) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [focused]);

  return (
    <Accordion.Item ref={ref} value={run.id} className="group">
      <Accordion.Header>
        <Accordion.Trigger className="hover:bg-ui-bg-base-hover focus-visible:bg-ui-bg-base-hover flex w-full items-center gap-x-3 px-6 py-3 text-left outline-none">
          <StatusBadge color={status.color} className="shrink-0">
            {t(`tools.test.result.${status.label}`)}
          </StatusBadge>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="txt-compact-small-plus text-ui-fg-base min-w-0 truncate">
              {title}
            </div>
            <Text size="xsmall" className="text-ui-fg-subtle truncate">
              {getFullDate({ date: run.createdAt, includeTime: true })} ·{" "}
              {t("tools.invocations.seconds", {
                value: toolRunSeconds(run.durationMs, i18n.language),
              })}
            </Text>
          </div>
          <ChevronDown className="text-ui-fg-muted shrink-0 transition-transform group-data-[state=open]:rotate-180" />
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Content className="flex flex-col gap-y-3 px-6 pb-4">
        {run.errorMessage && (
          <ToolRunValue
            label={t("tools.invocations.error")}
            value={run.errorMessage}
            tone="error"
          />
        )}
        <ToolRunValue
          label={t("tools.invocations.input")}
          value={run.inputArgs}
        />
        {run.outputResult !== undefined && run.outputResult !== null && (
          <ToolRunValue
            label={t("tools.invocations.output")}
            value={run.outputResult}
          />
        )}
        {run.conversationId && (
          <Button
            size="small"
            variant="secondary"
            className="self-start"
            asChild
          >
            <Link
              to={`/${workspaceSlug}/${ROUTES.Conversations}/${run.conversationId}`}
            >
              {t("tools.details.runs.openConversation")}
            </Link>
          </Button>
        )}
      </Accordion.Content>
    </Accordion.Item>
  );
};
