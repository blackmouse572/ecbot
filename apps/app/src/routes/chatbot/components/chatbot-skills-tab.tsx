import {
  useChatbotSkills,
  useDetachSkillFromChatbot,
  useToggleSkillOnChatbot,
} from "@/hooks/api/skills";
import { PlusMini, Trash } from "@medusajs/icons";
import {
  Button,
  Container,
  IconButton,
  Switch,
  Text,
  toast,
} from "@medusajs/ui";
import { ActionMenu, NoRecords } from "@repo/ui/common-components";
import { IconSparkles } from "@tabler/icons-react";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ROUTES } from "@/routes/constants";
import { withOriginAgent } from "@/utils/origin-agent";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChatbotSectionHeader } from "../chatbot-details/components/chatbot-section-header";
import { ChatbotSkillAddDrawer } from "./chatbot-skill-add-drawer";
import { ListSkeleton } from "@repo/ui/common-components";

type Props = {
  chatbotId: string;
  workspace: string;
};

/** The ready-made steps (Quy trình) this agent follows, each with a switch. */
export function ChatbotSkillsTab({ chatbotId, workspace }: Props) {
  const { t } = useTranslation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // A phone folds Remove into ⋯ beside the switch.
  const isPhone = useMediaQuery(PHONE_QUERY);

  const { chatbotSkills, isLoading, isError } = useChatbotSkills(
    workspace,
    chatbotId,
  );
  const { toggleSkillOnChatbot } = useToggleSkillOnChatbot(
    workspace,
    chatbotId,
  );
  const { detachSkillFromChatbot } = useDetachSkillFromChatbot(
    workspace,
    chatbotId,
  );

  const handleToggle = async (skillId: string, enabled: boolean) => {
    try {
      await toggleSkillOnChatbot({ skillId, enabled });
    } catch {
      toast.error(t("skills.chatbotTab.updateError"));
    }
  };

  const handleDetach = async (skillId: string) => {
    try {
      await detachSkillFromChatbot(skillId);
      toast.success(t("skills.chatbotTab.detachSuccess"));
    } catch {
      toast.error(t("skills.chatbotTab.detachError"));
    }
  };

  return (
    <Container className="divide-y p-0">
      <ChatbotSectionHeader
        title={
          <>
            {t("skills.title")}{" "}
            {!isLoading && !isError && (
              <span className="text-ui-fg-muted tabular-nums">
                {chatbotSkills.length}
              </span>
            )}
          </>
        }
        actions={
          <Button
            size="small"
            variant="secondary"
            onClick={() => setDrawerOpen(true)}
          >
            <PlusMini />
            {t("actions.add")}
          </Button>
        }
      />

      {isError ? (
        <div className="px-6 py-10 text-center">
          <Text size="small" className="text-ui-fg-subtle">
            {t("skills.chatbotTab.loadError")}
          </Text>
        </div>
      ) : isLoading ? (
        <ListSkeleton label={t("general.loading")} className="px-6 py-4" />
      ) : chatbotSkills.length === 0 ? (
        <NoRecords
          title={t("skills.chatbotTab.emptyTitle")}
          message={t("skills.chatbotTab.empty")}
          action={{
            to: withOriginAgent(
              `/${workspace}/${ROUTES.Skills}/create`,
              chatbotId,
            ),
            label: t("actions.createNew"),
          }}
          icon={<IconSparkles />}
        />
      ) : (
        <ul className="divide-y">
          {chatbotSkills.map((skill) => (
            <li
              key={skill.id}
              className="flex items-center justify-between gap-3 px-6 py-3 max-sm:px-4"
            >
              <div className="min-w-0">
                <Text size="small" weight="plus" className="truncate">
                  {skill.name}
                </Text>
                {skill.description && (
                  <Text
                    size="xsmall"
                    className="text-ui-fg-subtle line-clamp-1"
                  >
                    {skill.description}
                  </Text>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  aria-label={skill.name}
                  checked={skill.enabled}
                  onCheckedChange={(v) => handleToggle(skill.id, v)}
                />
                {isPhone ? (
                  <ActionMenu
                    groups={[
                      {
                        actions: [
                          {
                            icon: <Trash />,
                            label: t("actions.unlink"),
                            onClick: () => handleDetach(skill.id),
                          },
                        ],
                      },
                    ]}
                  />
                ) : (
                  <IconButton
                    size="small"
                    variant="transparent"
                    aria-label={t("actions.unlink")}
                    onClick={() => handleDetach(skill.id)}
                  >
                    <Trash />
                  </IconButton>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ChatbotSkillAddDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        chatbotId={chatbotId}
        workspace={workspace}
        attachedSkillIds={chatbotSkills.map((s) => s.id)}
      />
    </Container>
  );
}
