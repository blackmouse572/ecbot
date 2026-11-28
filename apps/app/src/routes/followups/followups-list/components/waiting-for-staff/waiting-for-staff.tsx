import { Button, Container, Heading, Text } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { useWaitingForStaffConversations } from "@/hooks/api/conversations";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ConversationListItem } from "@/routes/conversations/conversation-list/conversation-list-item";

/**
 * Conversations a handoff took out of the bot's hands and nobody has picked up
 * yet. They are not followup rows (nothing was scheduled), so they render from
 * the conversations list and disappear once someone resolves them.
 */
export const WaitingForStaff = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const {
    conversations,
    count,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
  } = useWaitingForStaffConversations();

  if (conversations.length === 0) return null;

  const basePath = `/${workspaceSlug}/${ROUTES.Conversations}`;

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-col gap-y-1 px-6 py-4">
        <Heading level="h2">{t("followups.waiting.title")}</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {t("followups.waiting.count", { count })}
        </Text>
      </div>
      <ul>
        {conversations.map((conversation) => (
          <li key={conversation.id}>
            <ConversationListItem
              conversation={conversation}
              basePath={basePath}
              isActive={false}
              hasNewHandoff
              showChatbot
            />
          </li>
        ))}
      </ul>
      {hasNextPage && (
        <div className="px-6 py-3">
          <Button
            size="small"
            variant="secondary"
            isLoading={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {t("followups.waiting.showMore")}
          </Button>
        </div>
      )}
    </Container>
  );
};
