import type { ToolRunResponseDto } from "@/hooks/api/tools";
import { useDate } from "@/hooks/use-date";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table";
import { StatusBadge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { TOOL_RUN_STATUS } from "../../constants";
import { toolRunArgsText } from "../utils";

type Props = {
  run: ToolRunResponseDto;
  agentName: string;
  onOpen: () => void;
};

/** One run in the list; pressing it opens its details. */
export const ToolRunRow: FC<Props> = ({ run, agentName, onOpen }) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const status = TOOL_RUN_STATUS[run.status];
  const summary =
    run.status === "SUCCESS"
      ? toolRunArgsText(run.inputArgs)
      : (run.errorMessage ?? toolRunArgsText(run.inputArgs));

  return (
    <button
      type="button"
      onClick={onOpen}
      className="hover:bg-ui-bg-base-hover focus-visible:bg-ui-bg-base-hover flex w-full items-center gap-x-4 px-6 py-3 text-left outline-none"
    >
      <Text size="small" className="text-ui-fg-subtle w-24 shrink-0">
        {getShortDate(run.createdAt)}
      </Text>
      <div className="flex min-w-0 flex-1 flex-col gap-y-0.5">
        <ChatbotNameCell name={agentName} />
        <Text size="small" className="text-ui-fg-subtle truncate">
          {summary}
        </Text>
      </div>
      <StatusBadge color={status.color} className="shrink-0">
        {t(`tools.test.result.${status.label}`)}
      </StatusBadge>
    </button>
  );
};
