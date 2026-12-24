import { useUnLinkAccount } from "@/hooks/api";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ChatBubbleLeftRight, Link as LinkIcon, Trash } from "@medusajs/icons";
import { toast, usePrompt } from "@medusajs/ui";
import type { AccountListResponseDto } from "@repo/client";
import { ActionMenu } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";

export const AccountActions = ({
  item,
  conversationsTo,
  onUnlinked,
}: {
  item: Pick<AccountListResponseDto, "id" | "link">;
  /** Adds "View conversations" first, e.g. on a phone where the page has no room for its button. */
  conversationsTo?: string;
  /** Runs after a successful unlink, e.g. to leave the deleted channel's page. */
  onUnlinked?: () => void;
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const unlinkAccount = useUnLinkAccount();
  const prompt = usePrompt();

  const handleUnlink = async (id: string) => {
    const confirmed = await prompt({
      title: t("accounts.unlink.confirm.title"),
      description: t("accounts.unlink.confirm.deleteChannelDescription"),
      variant: "danger",
      confirmText: t("accounts.unlink.confirm.confirmButton"),
      cancelText: t("actions.cancel"),
    });

    if (!confirmed) return;

    try {
      await unlinkAccount.mutateAsync(id);
      toast.success(t("accounts.unlink.success"));
      onUnlinked?.();
    } catch (error) {
      console.error("Failed to unlink account:", error);
      toast.error(t("accounts.unlink.error"));
    }
  };

  return (
    <ActionMenu
      groups={[
        {
          actions: [
            ...(conversationsTo
              ? [
                  {
                    icon: <ChatBubbleLeftRight />,
                    label: t("accounts.details.viewConversations"),
                    to: conversationsTo,
                  },
                ]
              : []),
            {
              icon: <LinkIcon />,
              label: t("accounts.list.action.viewProfile"),
              to: item.link,
            },
          ],
        },
        {
          actions: [
            {
              icon: <Trash />,
              label: t("accounts.list.action.unlink"),
              onClick: () => handleUnlink(item.id),
            },
          ],
        },
      ]}
    />
  );
};
