import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import {
  useRetryMarketingPost,
  type MarketingPostGetResponseDto,
} from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Link } from "react-router-dom";
import { PostActions } from "../components/post-actions";
import { useSuggestionActions } from "../use-suggestion-actions";
import { IconRefresh } from "@tabler/icons-react";
import { useDate } from "@/hooks/use-date";
import { Button, StatusBadge, Text, toast } from "@medusajs/ui";
import { ScrollArea } from "@repo/ui/components";
import { IconSparkles } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_POST_STATUS_COLOR } from "../../constants";
import { PostTargetRow } from "../components/post-target-row";
import { isEditable, splitTargets } from "../utils";
import { useCalendarParams } from "./use-calendar-params";
import { postDate } from "./utils";

type Props = { post: MarketingPostGetResponseDto };

/**
 * Xem nhanh: the whole post, every account it goes to, and what can be done
 * now. The text and photo scroll; the accounts and buttons stay in view. A Gợi
 * ý ends with Bỏ qua, Sửa, Duyệt like its card; any other post with Thử lại
 * when it failed, Sửa before it goes out, and ⋯ last.
 */
export const PostQuickLookBody: FC<Props> = ({ post }) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const at = postDate(post);
  const sent = post.status === "PUBLISHED" || post.status === "FAILED";
  const { failed, published } = splitTargets(post);
  const { restore } = useCalendarParams();
  const { workspaceSlug } = useWorkspaceParams();
  const retry = useRetryMarketingPost(workspaceSlug);
  const suggestion = useSuggestionActions(post);

  const handleRetry = async () => {
    try {
      await retry.mutateAsync(post.id);
      toast.success(t("marketing.posts.retry.done"));
    } catch {
      toast.error(t("marketing.posts.retry.failed"));
    }
  };

  const edit = (
    <Button size="small" variant="secondary" asChild>
      <Link to={`${post.id}/edit`} state={restore}>
        {t("marketing.suggestions.edit")}
      </Link>
    </Button>
  );

  const footer = (() => {
    if (post.status === "SUGGESTED") {
      return (
        <>
          <Button
            size="small"
            variant="transparent"
            isLoading={suggestion.skipping}
            onClick={() => void suggestion.skip()}
          >
            {t("marketing.suggestions.skip")}
          </Button>
          <div className="flex-1" />
          {edit}
          {suggestion.canApprove && (
            <Button
              size="small"
              isLoading={suggestion.approving}
              onClick={() => void suggestion.approve()}
            >
              {t("marketing.suggestions.approve")}
            </Button>
          )}
        </>
      );
    }

    return (
      <>
        <div className="flex-1" />
        {post.status === "FAILED" && (
          <Button
            size="small"
            variant="secondary"
            isLoading={retry.isPending}
            onClick={() => void handleRetry()}
          >
            <IconRefresh className="size-4" />
            {t("marketing.posts.retry.action")}
          </Button>
        )}
        {isEditable(post) && edit}
        <PostActions post={post} />
      </>
    );
  })();

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex items-center justify-between gap-x-2 px-4 pt-3 pb-2">
        <StatusBadge color={MARKETING_POST_STATUS_COLOR[post.status]}>
          {post.status === "FAILED" && published.length > 0
            ? t("marketing.posts.status.partial", {
                failed: failed.length,
                total: post.targets.length,
              })
            : t(`marketing.posts.status.${post.status}`)}
        </StatusBadge>
        {at && (
          <Text size="small" className="text-ui-fg-subtle tabular-nums">
            {formatDate(at, "EEEE d/M, HH:mm")}
          </Text>
        )}
      </div>
      {post.reason && (
        <div className="text-ui-fg-subtle flex items-start gap-x-2 px-4 pb-2">
          <IconSparkles className="text-ui-tag-purple-icon mt-0.5 size-4 shrink-0" />
          <Text size="small">{post.reason}</Text>
        </div>
      )}
      <ScrollArea
        className="flex h-auto min-h-0 flex-col"
        viewportClassName="h-auto min-h-0 flex-1"
      >
        <div className="flex flex-col gap-y-2 px-4 pb-3">
          {post.imageUrls[0] && (
            <img
              src={post.imageUrls[0]}
              alt=""
              className="aspect-[4/3] w-full shrink-0 rounded-md object-cover"
            />
          )}
          <Text
            size="small"
            className="text-ui-fg-base whitespace-pre-wrap break-words"
          >
            {post.text}
          </Text>
        </div>
      </ScrollArea>
      <div className="border-ui-border-base border-t">
        <span className="txt-compact-xsmall text-ui-fg-subtle block px-4 pt-2 pb-1">
          {sent
            ? t("marketing.posts.publishedOf", {
                published: published.length,
                total: post.targets.length,
              })
            : t("marketing.posts.accounts", { count: post.targets.length })}
        </span>
        <ScrollArea className="h-auto" viewportClassName="max-h-40">
          <div className="divide-ui-border-base flex flex-col divide-y px-1">
            {sent
              ? [...failed, ...published].map((target) => (
                  <PostTargetRow key={target.accountId} target={target} />
                ))
              : post.targets.map((target) => (
                  <div
                    key={target.accountId}
                    className="flex min-w-0 items-center gap-x-2 px-3 py-2"
                  >
                    <PlatformIcon type={target.accountType} size={16} />
                    <span className="txt-compact-small text-ui-fg-base truncate">
                      {target.accountName}
                    </span>
                  </div>
                ))}
          </div>
        </ScrollArea>
      </div>
      <div className="border-ui-border-base flex items-center gap-x-2 border-t px-4 py-3">
        {footer}
      </div>
    </div>
  );
};
