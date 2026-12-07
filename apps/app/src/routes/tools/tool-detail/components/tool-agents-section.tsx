import { useSetToolOnChatbot } from "@/hooks/api/tools";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import {
  ChatbotNameCell,
  ChatbotTypeCell,
} from "@/routes/chatbot/chatbot-list/components/chatbot-list-table";
import { Container, Heading, Switch, Text, toast } from "@medusajs/ui";
import type { ChatbotListResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ROUTES } from "../../../constants";

type Props = {
  toolId: string;
  agents: ChatbotListResponseDto[];
  /** Agents that have the tool on; undefined while loading. */
  enabledIds?: string[];
};

/** Every agent with a switch: the tool's own page turns it on or off for each. */
export const ToolAgentsSection: FC<Props> = ({
  toolId,
  agents,
  enabledIds,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const setOn = useSetToolOnChatbot(workspaceSlug, toolId);

  const toggle = (agent: ChatbotListResponseDto, on: boolean) =>
    setOn.mutate(
      { chatbotId: agent.id, on },
      {
        onSuccess: () =>
          toast.success(
            t(on ? "tools.details.agents.on" : "tools.details.agents.off", {
              name: agent.name,
            }),
          ),
        onError: () => toast.error(t("tools.details.agents.failed")),
      },
    );

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("tools.details.agents.title")}</Heading>
      </div>
      {agents.length === 0 && (
        <Text size="small" className="text-ui-fg-muted px-6 py-4">
          {t("tools.details.agents.empty")}
        </Text>
      )}
      {agents.length > 0 && (
        // A workspace can have many agents: the card stays short and scrolls.
        <ul className="max-h-80 divide-y overflow-y-auto">
          {agents.map((agent) => (
            <li
              key={agent.id}
              className="flex items-center justify-between gap-x-3 px-6 py-2"
            >
              <Link
                to={`/${workspaceSlug}/${ROUTES.Chatbot}/${agent.id}`}
                className="flex min-w-0 items-center gap-x-2 outline-none hover:underline focus-visible:underline"
              >
                <ChatbotNameCell
                  name={agent.name}
                  avatar={agent.avatar}
                  size="small"
                />
                <ChatbotTypeCell item={agent} />
              </Link>
              <Switch
                aria-label={t("tools.details.agents.toggle", {
                  name: agent.name,
                })}
                checked={enabledIds?.includes(agent.id) ?? false}
                disabled={!enabledIds || setOn.isPending}
                onCheckedChange={(on) => toggle(agent, on)}
              />
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
};
