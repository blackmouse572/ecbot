import type { KnowledgeItemResponseDto } from "@repo/client";
import type { TFunction } from "i18next";
import { linkReasonKey, readLinkSource } from "./link-source";

/** "Không cập nhật được: …" for a shared file whose last update failed. */
export function linkWarning(
  item: Pick<KnowledgeItemResponseDto, "status" | "metadata">,
  t: TFunction,
): string | undefined {
  const error =
    item.status === "COMPLETED"
      ? readLinkSource(item.metadata)?.error
      : undefined;
  return error
    ? t("knowledge_item.link.updateFailed", { reason: t(linkReasonKey(error)) })
    : undefined;
}
