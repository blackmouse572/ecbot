import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ChatBubbleLeftRight } from "@medusajs/icons";
import { Text } from "@medusajs/ui";
import type { FC, MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

type Props = { conversationId?: string | null };

/**
 * Cuộc trò chuyện: "Mở" opens the chat the order came from. The row is
 * already a link, so this is a button that navigates, not a nested link.
 */
export const ConversationLink: FC<Props> = ({ conversationId }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();

  if (!conversationId) {
    return (
      <Text size="small" className="text-ui-fg-muted">
        {t("orders.list.noConversation")}
      </Text>
    );
  }

  const open = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    navigate(`/${workspaceSlug}/${ROUTES.Conversations}/${conversationId}`);
  };

  return (
    <button
      type="button"
      onClick={open}
      className="txt-compact-small-plus text-ui-fg-interactive hover:text-ui-fg-interactive-hover focus-visible:shadow-borders-focus inline-flex items-center gap-x-1 rounded outline-none"
    >
      <ChatBubbleLeftRight className="size-4" />
      {t("orders.list.openConversation")}
    </button>
  );
};
