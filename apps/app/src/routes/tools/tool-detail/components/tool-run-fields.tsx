import type { ToolRunResponseDto } from "@/hooks/api/tools";
import { useDate } from "@/hooks/use-date";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table";
import { StatusBadge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { TOOL_RUN_STATUS } from "../../constants";
import { toolRunSeconds } from "../utils";
import { ToolRunField } from "./tool-run-field";

/** A run's details, as label and value rows. */
export const ToolRunFields: FC<{
  run: ToolRunResponseDto;
  agentName: string;
}> = ({ run, agentName }) => {
  const { t, i18n } = useTranslation();
  const { getFullDate } = useDate();
  const status = TOOL_RUN_STATUS[run.status];
  const args = Object.entries(run.inputArgs);

  return (
    <dl className="flex flex-col gap-y-4 overflow-y-auto px-6 py-4">
      <ToolRunField label={t("tools.details.run.at")}>
        {getFullDate({ date: run.createdAt, includeTime: true })}
      </ToolRunField>
      <ToolRunField label={t("tools.details.run.agent")}>
        <ChatbotNameCell name={agentName} />
      </ToolRunField>
      <ToolRunField label={t("tools.details.run.result")}>
        <StatusBadge color={status.color}>
          {t(`tools.test.result.${status.label}`)}
        </StatusBadge>
      </ToolRunField>
      <ToolRunField label={t("tools.details.run.duration")}>
        {t("tools.details.run.seconds", {
          value: toolRunSeconds(run.durationMs, i18n.language),
        })}
      </ToolRunField>
      {run.errorMessage && (
        <ToolRunField label={t("tools.details.run.error")}>
          <span className="text-ui-fg-error">{run.errorMessage}</span>
        </ToolRunField>
      )}
      <div className="flex flex-col gap-y-2">
        <Text size="small" weight="plus" asChild>
          <dt>{t("tools.details.run.sent")}</dt>
        </Text>
        <dd className="bg-ui-bg-subtle divide-y rounded-lg border">
          {args.length === 0 && (
            <Text size="small" className="text-ui-fg-muted px-3 py-2">
              {t("tools.details.run.sentNothing")}
            </Text>
          )}
          {args.map(([key, value]) => (
            <div key={key} className="flex gap-x-4 px-3 py-2">
              <Text
                size="small"
                className="text-ui-fg-subtle w-32 shrink-0 truncate font-mono"
              >
                {key}
              </Text>
              <Text size="small" className="min-w-0 break-words">
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </Text>
            </div>
          ))}
        </dd>
      </div>
    </dl>
  );
};
