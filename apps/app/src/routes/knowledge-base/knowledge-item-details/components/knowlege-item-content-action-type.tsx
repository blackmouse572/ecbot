import type { KnowledgeItemResponseDto } from "@repo/client";

import { ArrowDownTray, Eye } from "@medusajs/icons";
import { Button } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import { KB_LINK_PROVIDERS } from "../../constants";
import { readLinkSource } from "../../utils/link-source";

export function KnowledgeItemContentActionType(props: {
  item: KnowledgeItemResponseDto;
}) {
  const { t } = useTranslation();
  const { item } = props;
  const { type } = props.item;

  if (type === "URL") {
    const link = readLinkSource(item.metadata);
    return (
      <Button variant="secondary" asChild>
        <a href={item.content} target="_blank" rel="noreferrer">
          <Eye />
          {link
            ? t("knowledge_item.link.openIn", {
                app: KB_LINK_PROVIDERS[link.provider].name,
              })
            : t("actions.view")}
        </a>
      </Button>
    );
  } else if (type === "FILE" || type === "MEDIA") {
    return (
      <Button variant="secondary" asChild>
        <a
          href={item.attachment?.cdnUrl || item.attachment?.completedUrl}
          target="_blank"
          rel="noreferrer"
        >
          <ArrowDownTray />
          {t("actions.download")}
        </a>
      </Button>
    );
  }
  return null;
}
