import { useUnLinkAccount } from "@/hooks/api";
import { useUpdateRepliesPaused } from "@/hooks/api/accounts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ChatBubbleLeftRight, Link as LinkIcon, Trash } from "@medusajs/icons";
import { toast, usePrompt } from "@medusajs/ui";
import type { AccountListResponseDto } from "@repo/client";
import { ActionMenu } from "@repo/ui/common-components";
import { IconPlayerPause, IconPlayerPlay } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";

export const AccountActions = ({
  item,
  conversationsTo,
  onUnlinked,
}: {
  item: Pick<
    AccountListResponseDto,
    "id" | "link" | "status" | "repliesPaused"
  >;
  /** Adds "View conversations" first, e.g. on a phone where the page has no room for its button. */
  conversationsTo?: string;
  /** Runs after a successful unlink, e.g. to leave the deleted channel's page. */
  onUnlinked?: () => void;
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const unlinkAccount = useUnLinkAccount();
  const setPaused = useUpdateRepliesPaused(item.id);
  const prompt = usePrompt();

  const handleUnlink = async (id: string) => {
    const confirmed = await prompt({
      title: t("accounts.delete.title"),
      description: t("accounts.delete.description"),
      variant: "danger",
      confirmText: t("accounts.delete.label"),
      cancelText: t("actions.cancel"),
    });

    if (!confirmed) return;

    try {
      await unlinkAccount.mutateAsync(id);
      toast.success(t("accounts.delete.success"));
      onUnlinked?.();
    } catch (error) {
      console.error("Failed to unlink account:", error);
      toast.error(t("accounts.delete.error"));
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
        // Same on/off as the Agent trả lời switch; a disconnected channel
        // has to be reconnected instead.
        ...(item.status === "ACTIVE"
          ? [
              {
                actions: [
                  item.repliesPaused
                    ? {
                        icon: <IconPlayerPlay size={15} stroke={1.5} />,
                        label: t("accounts.list.action.activate"),
                        onClick: () => setPaused.mutate(false),
                      }
                    : {
                        icon: <IconPlayerPause size={15} stroke={1.5} />,
                        label: t("accounts.list.action.deactivate"),
                        onClick: () => setPaused.mutate(true),
                      },
                ],
              },
            ]
          : []),
        {
          actions: [
            {
              icon: <Trash />,
              label: t("accounts.delete.label"),
              onClick: () => handleUnlink(item.id),
            },
          ],
        },
      ]}
    />
  );
};
