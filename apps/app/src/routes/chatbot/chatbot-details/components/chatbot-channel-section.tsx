import { Container } from "@medusajs/ui";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ChatbotFlagRow } from "./chatbot-flag-row";
import { ChatbotSectionHeader } from "./chatbot-section-header";

type Props = { item: ChatbotGetDetailResponseDto };

/** What customers see on the channel while the agent works. */
export const ChatbotChannelSection: FC<Props> = ({ item }) => {
  const { t } = useTranslation();

  return (
    <Container className="divide-y p-0">
      <ChatbotSectionHeader title={t("chatbot.details.channel.title")} />
      <ChatbotFlagRow
        item={item}
        field="typingIndicator"
        title={t("chatbot.create.typingIndicator.label")}
        hint={t("chatbot.details.channel.typingHint")}
      />
      <ChatbotFlagRow
        item={item}
        field="autoRead"
        title={t("chatbot.create.autoRead.label")}
        hint={t("chatbot.details.channel.autoReadHint")}
      />
    </Container>
  );
};
