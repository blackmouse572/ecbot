import { useCancelFollowup } from "@/hooks/api/followups";
import { XCircle } from "@medusajs/icons";
import { toast, usePrompt } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

/** ⋯ on a reminder that has not gone out yet: cancel it. */
export const FollowupCancelMenu: FC<{ followupId: string }> = ({
  followupId,
}) => {
  const { t } = useTranslation();
  const cancelFollowup = useCancelFollowup();
  const prompt = usePrompt();

  const handleCancel = async () => {
    const confirmed = await prompt({
      title: t("followups.list.cancel.confirm.title"),
      description: t("followups.list.cancel.confirm.description"),
      variant: "danger",
      confirmText: t("followups.list.cancel.confirm.confirmButton"),
      cancelText: t("actions.cancel"),
    });
    if (!confirmed) return;

    try {
      await cancelFollowup.mutateAsync(followupId);
      toast.success(t("followups.list.cancel.success"));
    } catch {
      toast.error(t("followups.list.cancel.error"));
    }
  };

  return (
    <ActionMenu
      groups={[
        {
          actions: [
            {
              icon: <XCircle />,
              label: t("followups.list.cancel.action"),
              onClick: handleCancel,
            },
          ],
        },
      ]}
    />
  );
};
