import { useProcessKnowledgeItem } from "@/hooks/api/knowledge-base";
import { ArrowPath } from "@medusajs/icons";
import { Button, toast } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = {
  item: Pick<KnowledgeItemResponseDto, "id" | "knowledgeBaseId">;
};

/** Xử lý lại, right where a failed item shows: the same retry as its ⋯ menu. */
export const KnowledgeItemRetryButton: FC<Props> = ({ item }) => {
  const { t } = useTranslation();
  const process = useProcessKnowledgeItem();

  return (
    <Button
      size="small"
      variant="secondary"
      className="relative z-10"
      disabled={process.isPending}
      onClick={(event) => {
        // The row (a link on phones) opens the item; the button only retries.
        event.preventDefault();
        event.stopPropagation();
        process.mutate(
          { knowledgeBaseId: item.knowledgeBaseId, id: item.id },
          {
            onSuccess: () =>
              toast.success(t("knowledgeBase.actions.processQueued")),
          },
        );
      }}
    >
      <ArrowPath />
      {t("knowledgeBase.actions.reprocess")}
    </Button>
  );
};
