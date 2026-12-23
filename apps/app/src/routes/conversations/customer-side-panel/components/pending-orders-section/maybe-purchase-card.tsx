import {
  useCancelOrder,
  useConfirmOrder,
  type OrderGetResponseDto,
} from "@/hooks/api/orders";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { CheckMini } from "@medusajs/icons";
import { Button, StatusBadge, Text, toast } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/**
 * "Có thể đã mua": a sale Ecbot read in the chat but is unsure of. Xác nhận
 * counts it as a purchase, Không phải drops it (for members who can change
 * orders).
 */
export const MaybePurchaseCard: FC<{ purchase: OrderGetResponseDto }> = ({
  purchase,
}) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const canUpdate = useAbility().can("update", "ORDER");
  const confirm = useConfirmOrder(workspaceSlug, purchase.id);
  const dismiss = useCancelOrder(workspaceSlug, purchase.id);
  const summary = purchase.items[0]?.name;
  const group = purchase.items.find(
    (item) => item.productGroupName,
  )?.productGroupName;

  const run = async (
    mutation: typeof confirm | typeof dismiss,
    done: string,
  ) => {
    try {
      await mutation.mutateAsync();
      toast.success(done);
    } catch (error) {
      toast.error(readApiError(error).message ?? t("purchases.error"));
    }
  };

  return (
    <div className="bg-ui-bg-base border-ui-tag-orange-border flex flex-col gap-y-2 rounded-lg border px-3 py-2.5">
      <div className="flex items-center justify-between gap-x-2">
        <StatusBadge color="orange" className="whitespace-nowrap">
          {t("purchases.maybe.badge")}
        </StatusBadge>
        <Text size="xsmall" className="text-ui-fg-muted shrink-0">
          {getShortDate(purchase.orderedAt)}
        </Text>
      </div>
      {purchase.note && (
        <blockquote className="border-ui-border-strong txt-small text-ui-fg-subtle border-l-2 pl-2">
          {purchase.note}
        </blockquote>
      )}
      {summary && (
        <Text size="xsmall" className="text-ui-fg-muted">
          {t("purchases.maybe.read", { summary })}
        </Text>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {group && (
          <Text size="xsmall" className="text-ui-fg-muted">
            {t("purchases.maybe.group", { group })}
          </Text>
        )}
        {canUpdate && (
          <div className="ml-auto flex items-center gap-x-1.5 whitespace-nowrap">
            <Button
              size="small"
              variant="secondary"
              onClick={() => run(dismiss, t("purchases.maybe.dismissed"))}
              isLoading={dismiss.isPending}
              disabled={confirm.isPending}
            >
              {t("purchases.maybe.dismiss")}
            </Button>
            <Button
              size="small"
              onClick={() => run(confirm, t("purchases.maybe.confirmed"))}
              isLoading={confirm.isPending}
              disabled={dismiss.isPending}
            >
              <CheckMini />
              {t("purchases.maybe.confirm")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
