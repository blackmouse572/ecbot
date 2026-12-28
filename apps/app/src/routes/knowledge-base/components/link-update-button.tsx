import {
  knowledgeBaseQueryKeys,
  useKnowledgeItem,
  useUpdateKnowledgeLink,
} from "@/hooks/api/knowledge-base";
import { readApiError } from "@/libs/api-error";
import { ArrowPath } from "@medusajs/icons";
import { Button, toast } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import { readLinkSource } from "../utils/link-source";

type Props = {
  item: Pick<KnowledgeItemResponseDto, "id" | "knowledgeBaseId" | "metadata">;
  /** Cập nhật ngay on the item page; Thử lại after a failed update. */
  label: "update" | "retry";
};

/** How long the button waits for the new copy before it lets go. */
const WAIT_MS = 2 * 60_000;
const POLL_MS = 3_000;

/**
 * Reads a shared file again now. The item never shows as processing (the
 * agent keeps its copy meanwhile), so the button spins until the update
 * lands, then the page shows the new copy or why it failed.
 */
export const LinkUpdateButton: FC<Props> = ({ item, label }) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const update = useUpdateKnowledgeLink();
  // The last check's time when the update was asked for, while waiting.
  const [waitingFrom, setWaitingFrom] = useState<{
    checkedAt: string;
    since: number;
  } | null>(null);
  const { item: fresh } = useKnowledgeItem(item.knowledgeBaseId, item.id, {
    enabled: !!waitingFrom,
    refetchInterval: () => (waitingFrom ? POLL_MS : false),
  });
  const checkedAt = readLinkSource((fresh ?? item).metadata)?.checkedAt ?? "";

  useEffect(() => {
    if (!waitingFrom) return;
    const landed = checkedAt !== waitingFrom.checkedAt;
    if (landed || Date.now() - waitingFrom.since > WAIT_MS) {
      setWaitingFrom(null);
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
      const failed = !!readLinkSource(fresh?.metadata)?.error;
      if (landed && !failed) toast.success(t("knowledge_item.link.updated"));
    }
  }, [checkedAt, waitingFrom, fresh, queryClient, t]);

  const busy = update.isPending || !!waitingFrom;

  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      className="relative z-10"
      isLoading={busy}
      onClick={(event) => {
        // The row (a link on phones) opens the item; the button only updates.
        event.preventDefault();
        event.stopPropagation();
        const before = readLinkSource(item.metadata)?.checkedAt ?? "";
        update.mutate(
          { knowledgeBaseId: item.knowledgeBaseId, id: item.id },
          {
            onSuccess: () =>
              setWaitingFrom({ checkedAt: before, since: Date.now() }),
            onError: (error) =>
              toast.error(
                readApiError(error).message ??
                  t("knowledge_item.link.updateError"),
              ),
          },
        );
      }}
    >
      <ArrowPath />
      {label === "update"
        ? t("knowledge_item.link.updateNow")
        : t("knowledge_item.link.retry")}
    </Button>
  );
};
