import {
  useDeleteMarketingPost,
  useRetryMarketingPost,
  type MarketingPostGetResponseDto,
} from "@/hooks/api/marketing-posts";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ArrowPath, PencilSquare, Trash } from "@medusajs/icons";
import { toast, usePrompt } from "@medusajs/ui";
import { ActionMenu } from "@repo/ui/common-components";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { isEditable } from "../utils";

type Props = { post: MarketingPostGetResponseDto };

/** Row menu: Sửa before it goes out, Thử lại for a failed post, Xoá
 *  unless it is going out now. */
export const PostActions: FC<Props> = ({ post }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const prompt = usePrompt();
  const navigate = useNavigate();
  const retry = useRetryMarketingPost(workspaceSlug);
  const remove = useDeleteMarketingPost(workspaceSlug);
  const sent = post.status === "PUBLISHED" || post.status === "FAILED";

  const handleRetry = async () => {
    try {
      await retry.mutateAsync(post.id);
      toast.success(t("marketing.posts.retry.done"));
    } catch {
      toast.error(t("marketing.posts.retry.failed"));
    }
  };

  const { remove: removeUndoable } = useUndoableDelete();

  const handleDelete = async () => {
    // A draft goes at once with Hoàn tác. A scheduled post could go out in
    // those 10 seconds and a sent one stays on its channel, so they confirm.
    if (post.status === "DRAFT") {
      removeUndoable({
        id: post.id,
        message: t("marketing.posts.delete.draftDone"),
        commit: () => remove.mutateAsync(post.id),
        failedMessage: t("marketing.posts.delete.failed"),
      });
      return;
    }

    const confirmed = await prompt({
      title: t("marketing.posts.delete.title"),
      description: t(
        sent
          ? "marketing.posts.delete.sentDescription"
          : "marketing.posts.delete.description",
      ),
      confirmText: t("actions.delete"),
      cancelText: t("actions.cancel"),
    });

    if (!confirmed) return;

    try {
      await remove.mutateAsync(post.id);
      toast.success(t("marketing.posts.delete.done"));
    } catch {
      toast.error(t("marketing.posts.delete.failed"));
    }
  };

  const actions = [
    ...(isEditable(post)
      ? [
          {
            icon: <PencilSquare />,
            label: t("marketing.suggestions.edit"),
            onClick: () => navigate(`${post.id}/edit`),
          },
        ]
      : []),
    ...(post.status === "FAILED"
      ? [
          {
            icon: <ArrowPath />,
            label: t("marketing.posts.retry.action"),
            onClick: handleRetry,
          },
        ]
      : []),
    ...(post.status !== "PUBLISHING"
      ? [
          {
            icon: <Trash />,
            label: t("actions.delete"),
            onClick: handleDelete,
          },
        ]
      : []),
  ];

  if (!actions.length) return null;

  return <ActionMenu groups={[{ actions }]} />;
};
