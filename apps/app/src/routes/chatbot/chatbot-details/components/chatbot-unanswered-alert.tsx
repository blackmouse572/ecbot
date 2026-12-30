import { useOrderSettings } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import {
  migrateProfile,
  unansweredQuestions,
  type AgentProfile,
} from "@repo/agent-blueprint";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { Alert, Button, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/** N2: questions skipped in the builder wait here until the owner answers them. */
export const ChatbotUnansweredAlert: FC<{
  item: ChatbotGetDetailResponseDto;
}> = ({ item }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { enabled: ordersEnabled } = useOrderSettings(workspaceSlug);
  const profile = item.agentProfile as unknown as AgentProfile | null;
  const left = profile
    ? unansweredQuestions(migrateProfile(profile), { ordersEnabled }).length
    : 0;
  if (!left) return null;

  return (
    <Alert variant="info" className="animate-reveal">
      <div className="flex items-start justify-between gap-x-4">
        <div className="flex flex-col gap-0.5">
          <Text size="small" weight="plus">
            {t("agentBuilder.ui.unanswered", { count: left })}
          </Text>
          <Text size="small" className="text-ui-fg-subtle">
            {t("agentBuilder.ui.unansweredHint")}
          </Text>
        </div>
        <Button size="small" variant="secondary" className="shrink-0" asChild>
          <Link
            to={`/${workspaceSlug}/${ROUTES.Chatbot}/create?chatbotId=${item.id}`}
          >
            {t("agentBuilder.ui.answerMore")}
          </Link>
        </Button>
      </div>
    </Alert>
  );
};
