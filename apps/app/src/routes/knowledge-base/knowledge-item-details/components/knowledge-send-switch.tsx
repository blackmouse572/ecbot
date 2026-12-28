import {
  KNOWLEDGE_ITEM_PENDING_STATUSES,
  useUpdateKnowledgeItem,
} from "@/hooks/api/knowledge-base";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Switch, Text, toast } from "@medusajs/ui";
import type { KnowledgeItemResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

interface KnowledgeSendSwitchProps {
  item: KnowledgeItemResponseDto;
}

/**
 * Whether the agent may send an uploaded file or image to customers (a menu,
 * a price list, a product photo) on top of reading it. An image is sent until
 * turned off; a document only once turned on. Text and web pages render
 * nothing: there is no file to send.
 */
export const KnowledgeSendSwitch: FC<KnowledgeSendSwitchProps> = ({ item }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const update = useUpdateKnowledgeItem(
    workspaceSlug!,
    item.knowledgeBaseId,
    item.id,
  );

  if (item.type !== "FILE" && item.type !== "MEDIA") return null;

  const sendable =
    item.type === "MEDIA"
      ? item.metadata?.sendable !== false
      : item.metadata?.sendable === true;
  const onCheckedChange = async (next: boolean) => {
    try {
      await update.mutateAsync({ sendable: next });
      toast.success(
        t(next ? "knowledge_item.send.on" : "knowledge_item.send.off"),
      );
    } catch {
      toast.error(t("knowledge_item.send.error"));
    }
  };

  return (
    <div className="flex items-start gap-x-3 px-6 py-4">
      <Switch
        id="knowledge-item-sendable"
        checked={sendable}
        // A running ingest would undo the change: wait until it is done.
        disabled={
          update.isPending ||
          KNOWLEDGE_ITEM_PENDING_STATUSES.includes(item.status)
        }
        onCheckedChange={onCheckedChange}
        aria-describedby="knowledge-item-sendable-hint"
        className="mt-0.5 shrink-0"
      />
      <div className="flex flex-col gap-y-1">
        <label
          htmlFor="knowledge-item-sendable"
          className="txt-compact-small-plus text-ui-fg-base"
        >
          {t("knowledge_item.send.label")}
        </label>
        <Text
          id="knowledge-item-sendable-hint"
          size="small"
          className="text-ui-fg-subtle"
        >
          {t("knowledge_item.send.hint")}
        </Text>
      </div>
    </div>
  );
};
