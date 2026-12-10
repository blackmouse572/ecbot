import { clx } from "@medusajs/ui";
import { IconCheck, IconChecks } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Marker, MarkerContent, MarkerIcon } from "@repo/ui/common-components";
import type { MessageGetResponseDto } from "@/hooks/api/conversations";

interface Props {
  receipt?: MessageGetResponseDto["receipt"];
}

/** Đã gửi, Đã nhận or Đã xem under our newest message, as the channel reports it. */
export const MessageReceipt: FC<Props> = ({ receipt }) => {
  const { t } = useTranslation();
  const isRead = receipt === "READ";

  return (
    <Marker
      className={clx("justify-end", isRead && "text-ui-fg-interactive")}
      data-testid="message-receipt"
    >
      <MarkerIcon className={clx(isRead && "text-ui-fg-interactive")}>
        {receipt ? <IconChecks size={14} /> : <IconCheck size={14} />}
      </MarkerIcon>
      <MarkerContent>
        {isRead
          ? t("conversations.composer.receiptRead")
          : receipt === "DELIVERED"
            ? t("conversations.composer.receiptDelivered")
            : t("conversations.composer.receiptSent")}
      </MarkerContent>
    </Marker>
  );
};
