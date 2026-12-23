import { useChatbot } from "@/hooks/api";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ChatbotNameCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-name-cell";
import { ChatbotStatusCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-status-cell";
import { ChatbotTypeCell } from "@/routes/chatbot/chatbot-list/components/chatbot-list-table/chatbot-type-cell";
import { ROUTES } from "@/routes/constants";
import { ArrowUpRightOnBox } from "@medusajs/icons";
import { Container, Heading, IconButton, Skeleton } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";

type ChatbotSectionProps = {
  chatbotId: string;
  title?: string;
};

/**
 * Read-only card naming one chatbot in a single row (face, name, type,
 * status), with a jump to its page. Dates and the rest live on that page.
 */
export const ChatbotSection = ({ chatbotId, title }: ChatbotSectionProps) => {
  const { t } = useTranslation();
  const workspace = useWorkspaceParams();
  const { pathname } = useLocation();
  const { chatbot, isLoading } = useChatbot(chatbotId);
  const loaded = isLoading ? undefined : chatbot;

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-4 py-4 sm:px-6">
        <Heading>{title || t("chatbot.title")}</Heading>
        {loaded && (
          <IconButton variant="transparent" size="small" asChild>
            <Link
              to={`/${workspace.workspaceSlug}/${ROUTES.Chatbot}/${loaded.id}`}
              state={{ prev: pathname }}
              aria-label={t("accounts.details.openAgent")}
            >
              <ArrowUpRightOnBox />
            </Link>
          </IconButton>
        )}
      </div>
      {loaded ? (
        <div className="flex items-center gap-x-2 px-4 py-3 sm:px-6">
          <ChatbotNameCell
            name={loaded.name}
            size="small"
            className="w-auto min-w-0 shrink"
          />
          <span className="shrink-0">
            <ChatbotTypeCell item={loaded} />
          </span>
          <span className="ms-auto shrink-0">
            <ChatbotStatusCell item={loaded} />
          </span>
        </div>
      ) : (
        <div className="px-4 py-3 sm:px-6">
          <Skeleton className="h-7 w-full" />
        </div>
      )}
    </Container>
  );
};
