import { useChatbotModels } from "@/hooks/api/chatbot";
import { Badge, Container, Text } from "@medusajs/ui";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { SectionRow } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CHATBOT_EDIT_SECTIONS } from "../../constants";
import { ChatbotSectionEditButton } from "./chatbot-section-edit-button";
import { ChatbotSectionHeader } from "./chatbot-section-header";

type ChatbotSettingsSectionProps = { item: ChatbotGetDetailResponseDto };

/** Chatbot flags the card reads out as On or Off. */
type FlagField =
  | "typingIndicator"
  | "autoRead"
  | "guardrailEnabled"
  | "abandonedIntentFollowup";

/**
 * The flags owners look for, in plain read-only rows, plus the handoff and
 * follow-up rules and the model; Edit changes any of them.
 */
export const ChatbotSettingsSection: FC<ChatbotSettingsSectionProps> = ({
  item,
}) => {
  const { t } = useTranslation();
  const { models } = useChatbotModels();
  // The id until the list loads, or for a model no longer offered.
  const model =
    models.find((m) => m.id === item.modelTextName)?.name ?? item.modelTextName;

  const flagRow = (field: FlagField, title: string) => (
    <SectionRow
      key={field}
      title={title}
      value={item[field] ? t("general.on") : t("general.off")}
    />
  );
  const notSet = (
    <Text size="small" leading="compact" className="text-ui-fg-muted">
      {t("chatbot.details.messages.notSet")}
    </Text>
  );

  return (
    <Container className="divide-y p-0">
      <ChatbotSectionHeader
        title={t("chatbot.details.settings.title")}
        actions={
          <ChatbotSectionEditButton to={CHATBOT_EDIT_SECTIONS.settings.path} />
        }
      />
      {flagRow("typingIndicator", t("chatbot.create.typingIndicator.label"))}
      {flagRow("autoRead", t("chatbot.create.autoRead.label"))}
      {flagRow("guardrailEnabled", t("chatbot.create.guardrailEnabled"))}
      <SectionRow
        title={t("chatbot.create.handoffKeywords")}
        value={
          item.handoffKeywords?.length
            ? item.handoffKeywords.map((keyword) => (
                <Badge key={keyword} size="2xsmall">
                  {keyword}
                </Badge>
              ))
            : notSet
        }
      />
      <SectionRow
        title={t("chatbot.create.followupRules")}
        value={
          item.followupRules?.trim() ? (
            <Text size="small" leading="compact" className="line-clamp-2">
              {item.followupRules}
            </Text>
          ) : (
            notSet
          )
        }
      />
      {flagRow(
        "abandonedIntentFollowup",
        t("chatbot.create.abandonedIntentFollowup.label"),
      )}
      <SectionRow title={t("chatbot.create.model")} value={model} />
    </Container>
  );
};
