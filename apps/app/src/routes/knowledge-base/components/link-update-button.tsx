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
import { KB_LINK_UPDATE_POLL_MS, KB_LINK_UPDATE_WAIT_MS } from "../constants";

type Props = {
  item: Pick<KnowledgeItemResponseDto, "id" | "knowledgeBaseId" | "metadata">;
  /** Cập nhật ngay on the item page; Thử lại after a failed update. */
  label: "update" | "retry";
};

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
  } | null>(null);
  const { item: fresh } = useKnowledgeItem(item.knowledgeBaseId, item.id, {
    enabled: !!waitingFrom,
    refetchInterval: () => (waitingFrom ? KB_LINK_UPDATE_POLL_MS : false),
  });
  const checkedAt = readLinkSource((fresh ?? item).metadata)?.checkedAt ?? "";

  const freshError = readLinkSource(fresh?.metadata)?.error;

  // The new copy landed (checkedAt moved): stop, refresh the lists, and say
  // so unless it failed (the page then shows why).
  useEffect(() => {
    if (!waitingFrom || checkedAt === waitingFrom.checkedAt) return;
    setWaitingFrom(null);
    queryClient.invalidateQueries({ queryKey: knowledgeBaseQueryKeys.items() });
    if (!freshError) toast.success(t("knowledge_item.link.updated"));
  }, [checkedAt, waitingFrom, freshError, queryClient, t]);

  // Nothing landed in time: a real timer, since unchanged polls keep the same
  // data and would never re-run the effect above.
  useEffect(() => {
    if (!waitingFrom) return;
    const timer = setTimeout(() => {
      setWaitingFrom(null);
      queryClient.invalidateQueries({
        queryKey: knowledgeBaseQueryKeys.items(),
      });
    }, KB_LINK_UPDATE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waitingFrom, queryClient]);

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
            onSuccess: () => setWaitingFrom({ checkedAt: before }),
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
