import {
  useDeleteMarketingPost,
  useUpdateMarketingPost,
  type MarketingPostGetResponseDto,
} from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { toast } from "@medusajs/ui";
import { useTranslation } from "react-i18next";
import {
  fromPost,
  postPlatforms,
  toPostBody,
} from "../components/post-compose/utils";

/** The accounts a post goes to, in the shape postPlatforms reads. */
export const postAccounts = (post: MarketingPostGetResponseDto) =>
  post.targets.map((target) => ({
    id: target.accountId,
    type: target.accountType,
  }));

/**
 * Duyệt and Bỏ qua for one Gợi ý, shared by its card and its quick look. A
 * slot already past can't be scheduled: only Sửa (pick a new time) is left.
 */
export const useSuggestionActions = (post: MarketingPostGetResponseDto) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const update = useUpdateMarketingPost(workspaceSlug);
  const remove = useDeleteMarketingPost(workspaceSlug);
  const at = post.scheduledAt ? new Date(post.scheduledAt) : null;
  const canApprove = !!at && at.getTime() > Date.now() + 60_000;

  const approve = async () => {
    const data = { ...fromPost(post), when: "later" as const };
    try {
      await update.mutateAsync({
        post: post.id,
        body: toPostBody(
          data,
          postPlatforms(postAccounts(post), data.accountIds),
        ),
      });
      toast.success(t("marketing.suggestions.approved"));
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.suggestions.failed"),
      );
    }
  };

  const skip = async () => {
    try {
      await remove.mutateAsync(post.id);
      toast.success(t("marketing.suggestions.skipped"));
    } catch {
      toast.error(t("marketing.suggestions.failed"));
    }
  };

  return {
    at,
    canApprove,
    approve,
    skip,
    approving: update.isPending,
    skipping: remove.isPending,
  };
};
