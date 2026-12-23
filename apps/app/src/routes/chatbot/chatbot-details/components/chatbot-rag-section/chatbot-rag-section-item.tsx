import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { KB_TYPE_CONFIG } from "@/routes/knowledge-base/constants";
import { ActionMenu } from "@repo/ui/common-components";
import { KnowledgeItemTypeIcon } from "@/routes/knowledge-base/knowledge-base-list/components/knowledge-base-list-table/knowledge-item-type-icon";
import { KnowledgeItemStatusCell } from "@/routes/knowledge-base/knowledge-base-list/components/knowledge-base-list-table/knowledge-item-status-cell";
import { clx, Text, IconButton } from "@medusajs/ui";
import type { ChatbotKnowledgeItemResponseDto } from "@repo/client";
import { IconEye, IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

type ChatbotKnowledgeItemProps = {
  item: ChatbotKnowledgeItemResponseDto;
  className?: string;
  onUnlink?: (id: string) => void;
  onPreview?: (item: ChatbotKnowledgeItemResponseDto) => void;
  isUnlinking?: boolean;
};

/** A linked knowledge item as a row, with the same icon and status badge as the Knowledge Base list. */
export function ChatbotRAGSectionItem({
  item,
  className,
  onUnlink,
  onPreview,
  isUnlinking,
}: ChatbotKnowledgeItemProps) {
  const { t } = useTranslation();
  const { knowledgeItem } = item;
  // A phone folds Preview and Remove into ⋯ so the name keeps the width.
  const isPhone = useMediaQuery(PHONE_QUERY);
  const name = knowledgeItem?.title || t("knowledgeItem.untitled", "Untitled");
  const typeConfig = KB_TYPE_CONFIG[knowledgeItem?.type] ?? KB_TYPE_CONFIG.TEXT;
  // chatbotCount includes this agent.
  const otherAgents = (knowledgeItem?.chatbotCount ?? 0) - 1;

  return (
    <li
      className={clx(
        "flex items-center gap-3 px-6 py-3 max-sm:px-4",
        className,
      )}
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md shadow-borders-base">
        <KnowledgeItemTypeIcon
          type={knowledgeItem?.type}
          mime={knowledgeItem?.attachment?.mime}
        />
      </span>
      <div className="min-w-0 flex-1">
        <Text size="small" weight="plus" className="truncate">
          {name}
        </Text>
        <Text size="xsmall" className="text-ui-fg-subtle truncate">
          {typeConfig.label}
          {otherAgents > 0 &&
            ` · ${t("chatbot.details.capabilities.sharedWith", {
              count: otherAgents,
            })}`}
        </Text>
      </div>

      <div className="flex shrink-0 items-center gap-x-2">
        <KnowledgeItemStatusCell
          status={knowledgeItem?.status}
          errorMessage={knowledgeItem?.errorMessage}
          processedAt={knowledgeItem?.processedAt}
        />
        {isPhone ? (
          <ActionMenu
            groups={[
              {
                actions: [
                  {
                    icon: <IconEye size={16} />,
                    label: t("actions.preview"),
                    onClick: () => onPreview?.(item),
                  },
                  {
                    icon: <IconTrash size={16} />,
                    label: t("actions.unlink", "Unlink"),
                    onClick: () => onUnlink?.(knowledgeItem?.id),
                  },
                ],
              },
            ]}
          />
        ) : (
          <>
            <IconButton
              onClick={() => onPreview?.(item)}
              variant="transparent"
              size="small"
              aria-label={t("actions.preview")}
            >
              <IconEye size={16} />
            </IconButton>
            <IconButton
              onClick={() => onUnlink?.(knowledgeItem?.id)}
              isLoading={isUnlinking}
              disabled={isUnlinking}
              variant="transparent"
              size="small"
              aria-label={t("actions.unlink", "Unlink")}
            >
              <IconTrash size={16} />
            </IconButton>
          </>
        )}
      </div>
    </li>
  );
}
