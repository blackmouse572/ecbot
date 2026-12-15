import { UndoToastButton } from "@/components/undo-toast/undo-toast-button";
import {
  useRescheduleMarketingPost,
  type MarketingPostGetResponseDto,
} from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { toast } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import {
  fromPost,
  postPlatforms,
  toLocalInput,
  toPostBody,
} from "../../components/post-compose/utils";
import { postAccounts } from "../use-suggestion-actions";
import { UNDO_MS } from "./constants";

type Post = MarketingPostGetResponseDto;

/** The post exactly as it is, set to go out at a new time. */
const bodyAt = (post: Post, at: Date) => {
  const data = {
    ...fromPost(post),
    when: "later" as const,
    publishAt: toLocalInput(at),
  };
  return toPostBody(data, postPlatforms(postAccounts(post), data.accountIds));
};

/**
 * Dời giờ: the post moves on screen at once, the toast offers Hoàn tác, and
 * a refused save puts it back where it was with the reason.
 */
export const useMovePost = () => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const reschedule = useRescheduleMarketingPost(workspaceSlug);

  const save = (post: Post, at: Date) =>
    reschedule.mutateAsync({ post: post.id, body: bodyAt(post, at) });

  const failed = (error: unknown) =>
    toast.error(
      readApiError(error).message ?? t("marketing.posts.calendar.moveFailed"),
    );

  return (post: Post, at: Date) => {
    const from = new Date(post.scheduledAt!);
    const toastId = `post-move-${post.id}`;
    const moved = { ...post, scheduledAt: at.toISOString() };

    toast.success(
      t("marketing.posts.calendar.moved", {
        time: formatDate(at, "EEEE d/M, HH:mm"),
      }),
      {
        id: toastId,
        duration: UNDO_MS,
        description: (
          <UndoToastButton
            toastId={toastId}
            onUndo={() => save(moved, from).catch(failed)}
          />
        ),
      },
    );
    save(post, at).catch((error) => {
      toast.dismiss(toastId);
      failed(error);
    });
  };
};
