import { useChatbotModels } from "@/hooks/api/chatbot";
import { Container } from "@medusajs/ui";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { SectionRow } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CHATBOT_EDIT_SECTIONS } from "../../constants";
import { ChatbotFlagRow } from "./chatbot-flag-row";
import { ChatbotSectionEditButton } from "./chatbot-section-edit-button";
import { ChatbotSectionHeader } from "./chatbot-section-header";

type ChatbotSettingsSectionProps = { item: ChatbotGetDetailResponseDto };

/**
 * The AI model and the safety filter. The filter turns on from the card;
 * the drawer picks the model and the filter's options.
 */
export const ChatbotSettingsSection: FC<ChatbotSettingsSectionProps> = ({
  item,
}) => {
  const { t } = useTranslation();
  const { models } = useChatbotModels();
  // The id until the list loads, or for a model no longer offered.
  const model =
    models.find((m) => m.id === item.modelTextName)?.name ?? item.modelTextName;

  return (
    <Container className="divide-y p-0">
      <ChatbotSectionHeader
        title={t("chatbot.details.settings.title")}
        actions={
          <ChatbotSectionEditButton to={CHATBOT_EDIT_SECTIONS.settings.path} />
        }
      />
      <SectionRow title={t("chatbot.create.model")} value={model} />
      <ChatbotFlagRow
        item={item}
        field="guardrailEnabled"
        title={t("chatbot.create.guardrailEnabled")}
        hint={t("chatbot.details.settings.guardrailHint")}
      />
    </Container>
  );
};
