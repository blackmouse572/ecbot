import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { SkillRecommendations } from "@/routes/chatbot/components/skill-recommendations/skill-recommendations";
import { useSkillRecommendations } from "@/routes/chatbot/components/skill-recommendations/use-skill-recommendations";
import {
  BookOpen,
  ChatBubbleLeftRight,
  Channels,
  Sparkles,
} from "@medusajs/icons";
import { Container, Drawer, Heading, Text } from "@medusajs/ui";
import { migrateProfile, type AgentProfile } from "@repo/agent-blueprint";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { useState, type FC, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { CHATBOT_EDIT_SECTIONS } from "../../constants";

type Props = {
  item: Pick<
    ChatbotGetDetailResponseDto,
    "id" | "accounts" | "welcomeMessage" | "agentProfile"
  >;
  /** Knowledge items linked to the agent; undefined while loading. */
  knowledgeCount?: number;
  onOpenKnowledge: () => void;
};

const ROW =
  "hover:bg-ui-bg-base-hover flex w-full items-start gap-x-3 px-6 py-4 text-left transition-colors";

/**
 * What would make this agent answer better, as rows like the dashboard's
 * getting-started checklist. Only undone steps show; with none, no card.
 */
export const ChatbotNextStepsSection: FC<Props> = ({
  item,
  knowledgeCount,
  onOpenKnowledge,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const [suggesting, setSuggesting] = useState(false);
  // Only an agent made in the builder has jobs to suggest skills for.
  const profile = item.agentProfile
    ? migrateProfile(item.agentProfile as unknown as AgentProfile)
    : null;
  const { skills } = useSkillRecommendations(workspaceSlug, item.id, profile);

  const content = (key: string, icon: ReactNode) => (
    <>
      <span
        aria-hidden
        className="bg-ui-bg-component text-ui-fg-subtle shadow-borders-base flex size-8 shrink-0 items-center justify-center rounded-md"
      >
        {icon}
      </span>
      <div className="min-w-0">
        <Text weight="plus" className="text-ui-fg-base">
          {t(`chatbot.details.nextSteps.steps.${key}.title`)}
        </Text>
        <Text size="small" className="text-ui-fg-subtle">
          {t(`chatbot.details.nextSteps.steps.${key}.description`)}
        </Text>
      </div>
    </>
  );

  const steps = [
    !item.accounts?.length && (
      <Link
        key="channel"
        to={`/${workspaceSlug}/${ROUTES.Accounts}/create`}
        className={ROW}
      >
        {content("channel", <Channels />)}
      </Link>
    ),
    knowledgeCount === 0 && (
      <button
        key="knowledge"
        type="button"
        onClick={onOpenKnowledge}
        className={ROW}
      >
        {content("knowledge", <BookOpen />)}
      </button>
    ),
    skills.length > 0 && (
      <button
        key="skills"
        type="button"
        onClick={() => setSuggesting(true)}
        className={ROW}
      >
        {content("skills", <Sparkles />)}
      </button>
    ),
    !item.welcomeMessage?.trim() && (
      <Link
        key="welcome"
        to={CHATBOT_EDIT_SECTIONS.messages.path}
        className={ROW}
      >
        {content("welcome", <ChatBubbleLeftRight />)}
      </Link>
    ),
  ].filter(Boolean);

  if (steps.length === 0) return null;

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">{t("chatbot.details.nextSteps.title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("chatbot.details.nextSteps.description")}
        </Text>
      </div>
      <ol className="divide-y">
        {steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      {profile && (
        <Drawer open={suggesting} onOpenChange={setSuggesting}>
          <Drawer.Content>
            <Drawer.Header>
              <Drawer.Title>
                {t("chatbot.details.nextSteps.steps.skills.title")}
              </Drawer.Title>
            </Drawer.Header>
            <Drawer.Body className="overflow-y-auto">
              <SkillRecommendations
                workspace={workspaceSlug}
                chatbotId={item.id}
                profile={profile}
                onDone={() => setSuggesting(false)}
              />
            </Drawer.Body>
          </Drawer.Content>
        </Drawer>
      )}
    </Container>
  );
};
