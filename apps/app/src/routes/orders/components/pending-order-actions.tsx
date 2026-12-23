import type { OrderGetResponseDto } from "@/hooks/api/orders";
import { CheckMini } from "@medusajs/icons";
import { Button, clx } from "@medusajs/ui";
import type { FC, MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { useOrderActions } from "./use-order-actions";

type Props = {
  order: Pick<OrderGetResponseDto, "id" | "code" | "source" | "status">;
  /** On a phone card the two buttons share the card's width. */
  fill?: boolean;
};

/**
 * Hủy (or "Không phải" for Ecbot's guess) and Chốt đơn on a waiting order.
 * The row is a link to the order, so a click here must not open it.
 */
export const PendingOrderActions: FC<Props> = ({ order, fill }) => {
  const { t } = useTranslation();
  const { confirm, cancel, isGuess, isConfirming, isCancelling } =
    useOrderActions(order);

  const stop =
    (action: () => Promise<boolean>) => (event: MouseEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      void action();
    };

  return (
    <div
      className={clx(
        "flex items-center gap-x-1.5",
        fill ? "w-full" : "ms-auto",
      )}
    >
      <Button
        size="small"
        variant="secondary"
        className={clx(fill && "flex-1")}
        onClick={stop(cancel)}
        isLoading={isCancelling}
        disabled={isConfirming}
      >
        {isGuess ? t("orders.actions.notIt") : t("orders.actions.cancel")}
      </Button>
      <Button
        size="small"
        className={clx(fill && "flex-1")}
        onClick={stop(confirm)}
        isLoading={isConfirming}
        disabled={isCancelling}
      >
        <CheckMini />
        {t("orders.actions.confirm")}
      </Button>
    </div>
  );
};
