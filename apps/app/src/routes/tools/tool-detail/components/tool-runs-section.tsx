import type { ToolActivityResponseDto } from "@repo/client";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table";
import { Container, Heading, StatusBadge, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ROUTES } from "../../../constants";
import { TOOL_RUN_STATUS } from "../../constants";

type Props = {
  activity?: ToolActivityResponseDto;
  /** Agent names by id, for the agent that made each run. */
  agentNames: Map<string, string>;
};

/** What the bot asked the tool, short: "ma_don: DH-261205, sdt: 0903…". */
const argsText = (args: Record<string, unknown>) =>
  Object.entries(args)
    .map(([key, value]) =>
      typeof value === "object" ? key : `${key}: ${String(value)}`,
    )
    .join(", ");

/** The tool's newest runs, so owners see it works before any settings. */
export const ToolRunsSection: FC<Props> = ({ activity, agentNames }) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const stats = activity?.stats;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between gap-x-4 px-6 py-4">
        <Heading level="h2">{t("tools.details.runs.title")}</Heading>
        {stats && stats.total > 0 && (
          <Text size="small" className="text-ui-fg-subtle tabular-nums">
            {t("tools.details.runs.summary", {
              count: stats.total,
              failed: stats.error + stats.timeout,
            })}
          </Text>
        )}
      </div>
      {activity && activity.recent.length === 0 && (
        <Text size="small" className="text-ui-fg-muted px-6 py-4">
          {t("tools.details.runs.empty")}
        </Text>
      )}
      {activity?.recent.map((run) => {
        const status = TOOL_RUN_STATUS[run.status];
        const row = (
          <>
            <Text size="small" className="text-ui-fg-subtle w-24 shrink-0">
              {getShortDate(run.createdAt)}
            </Text>
            <div className="flex min-w-0 flex-1 flex-col gap-y-0.5">
              <ChatbotNameCell name={agentNames.get(run.chatbotId) ?? ""} />
              <Text
                size="small"
                className="text-ui-fg-subtle truncate"
                title={run.errorMessage ?? argsText(run.inputArgs)}
              >
                {run.status === "SUCCESS"
                  ? argsText(run.inputArgs)
                  : (run.errorMessage ?? argsText(run.inputArgs))}
              </Text>
            </div>
            <StatusBadge color={status.color} className="shrink-0">
              {t(`tools.test.result.${status.label}`)}
            </StatusBadge>
          </>
        );
        const className = "flex items-center gap-x-4 px-6 py-3";

        return run.conversationId ? (
          <Link
            key={run.id}
            to={`/${workspaceSlug}/${ROUTES.Conversations}/${run.conversationId}`}
            aria-label={t("tools.details.runs.openConversation")}
            className={`${className} hover:bg-ui-bg-base-hover outline-none focus-visible:bg-ui-bg-base-hover`}
          >
            {row}
          </Link>
        ) : (
          <div key={run.id} className={className}>
            {row}
          </div>
        );
      })}
    </Container>
  );
};
