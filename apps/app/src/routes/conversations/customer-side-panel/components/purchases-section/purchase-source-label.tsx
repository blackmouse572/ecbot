import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { ChatBubble, DocumentText, PencilSquare, Robot } from "@medusajs/icons";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";

const ICONS: Record<OrderGetResponseDto["source"], ReactNode> = {
  BOT: <Robot className="text-ui-fg-interactive size-3.5" />,
  CHAT: <ChatBubble className="text-ui-fg-interactive size-3.5" />,
  IMPORT: <DocumentText className="text-ui-tag-green-icon size-3.5" />,
  MANUAL: <PencilSquare className="text-ui-fg-muted size-3.5" />,
};

/**
 * Where a purchase came from: the bot took it, Ecbot read the chat, staff
 * added it, or a file.
 */
export const PurchaseSourceLabel: FC<{
  source: OrderGetResponseDto["source"];
}> = ({ source }) => {
  const { t } = useTranslation();

  return (
    <span className="txt-compact-xsmall text-ui-fg-muted flex items-center gap-x-1 whitespace-nowrap">
      {ICONS[source]}
      {t(`purchases.source.${source}`)}
    </span>
  );
};
