import { RouteFocusModal } from "@/components/modals";
import { useMarketingPost } from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { FormSkeleton } from "@repo/ui/common-components";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { PostComposeForm } from "../components/post-compose/post-compose-form";

/** Sửa: a post that has not gone out, or a suggestion before Duyệt. */
export const MarketingPostEdit = () => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { postId = "" } = useParams<{ postId: string }>();
  const { post, isLoading, isError, error } = useMarketingPost(
    workspaceSlug,
    postId,
  );

  if (isError) {
    throw error;
  }

  return (
    <RouteFocusModal>
      {isLoading || !post ? (
        <>
          <RouteFocusModal.Header />
          <RouteFocusModal.Body className="flex justify-center p-10">
            <RouteFocusModal.Title className="sr-only">
              {t("marketing.compose.editTitle")}
            </RouteFocusModal.Title>
            <FormSkeleton label={t("general.loading")} />
          </RouteFocusModal.Body>
        </>
      ) : (
        <PostComposeForm post={post} />
      )}
    </RouteFocusModal>
  );
};
