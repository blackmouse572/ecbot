import { Badge, Container, Text } from "@medusajs/ui";
import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { SectionRow } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { CHATBOT_EDIT_SECTIONS } from "../../constants";
import { ChatbotFlagRow } from "./chatbot-flag-row";
import { ChatbotSectionEditButton } from "./chatbot-section-edit-button";
import { ChatbotSectionHeader } from "./chatbot-section-header";

type Props = { item: ChatbotGetDetailResponseDto };

/**
 * The shop's own rules for when the agent hands a chat to a person and when
 * it messages a customer again: part of how it replies, not a technical
 * setting.
 */
export const ChatbotHandoffSection: FC<Props> = ({ item }) => {
  const { t } = useTranslation();
  const notSet = (
    <Text size="small" leading="compact" className="text-ui-fg-muted">
      {t("chatbot.details.messages.notSet")}
    </Text>
  );

  return (
    <Container className="divide-y p-0">
      <ChatbotSectionHeader
        title={t("chatbot.details.handoff.title")}
        actions={
          <ChatbotSectionEditButton to={CHATBOT_EDIT_SECTIONS.handoff.path} />
        }
      />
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
      <ChatbotFlagRow
        item={item}
        field="abandonedIntentFollowup"
        title={t("chatbot.create.abandonedIntentFollowup.label")}
      />
    </Container>
  );
};
