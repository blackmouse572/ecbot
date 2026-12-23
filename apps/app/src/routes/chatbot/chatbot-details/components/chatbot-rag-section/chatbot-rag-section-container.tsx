import { Button, Container } from "@medusajs/ui";
import { IconPlus } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChatbotSectionHeader } from "../chatbot-section-header";

type Props = {
  /** How many items the agent reads; hidden while they load. */
  count?: number;
  children?: ReactNode;
  onAddClick?: () => void;
};

/** The knowledge card on the Kiến thức tab: title with its count, then Add. */
export function ChatbotRAGSectionContainer({
  count,
  children,
  onAddClick,
}: Props) {
  const { t } = useTranslation();

  return (
    <Container className="divide-y p-0">
      <ChatbotSectionHeader
        title={
          <>
            {t("knowledgeBase.title")}{" "}
            {count !== undefined && (
              <span className="text-ui-fg-muted tabular-nums">{count}</span>
            )}
          </>
        }
        actions={
          onAddClick && (
            <Button variant="secondary" size="small" onClick={onAddClick}>
              <IconPlus size={16} />
              {t("actions.add")}
            </Button>
          )
        }
      />
      {children}
    </Container>
  );
}
