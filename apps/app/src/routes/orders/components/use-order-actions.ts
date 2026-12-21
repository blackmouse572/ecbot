import {
  useCancelOrder,
  useConfirmOrder,
  type OrderGetResponseDto,
} from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { toast, usePrompt } from "@medusajs/ui";
import { useTranslation } from "react-i18next";

/**
 * Chốt đơn and Hủy for a waiting order. Hủy asks first, since a cancelled
 * order stays cancelled; "Không phải" on Ecbot's guess does not.
 */
export const useOrderActions = (
  order: Pick<OrderGetResponseDto, "id" | "code" | "source" | "status">,
) => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const { workspaceSlug } = useWorkspaceParams();
  const confirmMutation = useConfirmOrder(workspaceSlug, order.id);
  const cancelMutation = useCancelOrder(workspaceSlug, order.id);
  // Ecbot's guess while it waits; once confirmed it is a real order.
  const isGuess = order.source === "CHAT" && order.status === "PENDING";

  const run = async (
    mutation: typeof confirmMutation | typeof cancelMutation,
    done: string,
  ) => {
    try {
      await mutation.mutateAsync();
      toast.success(done);
      return true;
    } catch (error) {
      toast.error(readApiError(error).message ?? t("orders.error"));
      return false;
    }
  };

  const confirm = () =>
    run(confirmMutation, t("orders.actions.confirmed", { code: order.code }));

  const cancel = async () => {
    if (isGuess) {
      return run(cancelMutation, t("orders.actions.dismissed"));
    }

    const confirmed = await prompt({
      title: t("orders.actions.cancelTitle", { code: order.code }),
      description: t("orders.actions.cancelDescription"),
      variant: "danger",
      confirmText: t("orders.actions.cancelOrder"),
      cancelText: t("orders.actions.keep"),
    });

    if (!confirmed) return false;

    return run(
      cancelMutation,
      t("orders.actions.cancelled", { code: order.code }),
    );
  };

  return {
    confirm,
    cancel,
    isGuess,
    isConfirming: confirmMutation.isPending,
    isCancelling: cancelMutation.isPending,
  };
};
