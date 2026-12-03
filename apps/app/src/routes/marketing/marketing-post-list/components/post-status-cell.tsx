import {
  useRetryMarketingPost,
  type MarketingPostGetResponseDto,
} from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { Button, StatusBadge, toast } from "@medusajs/ui";
import { IconRefresh } from "@tabler/icons-react";
import { Popover as RadixPopover } from "radix-ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_POST_STATUS_COLOR } from "../../constants";
import { splitTargets } from "../utils";
import { PostTargetRow } from "./post-target-row";

type Props = { post: MarketingPostGetResponseDto };

/**
 * Trạng thái. Once a post went out, the badge opens each account's result:
 * Xem bài where it posted, and the fix where it did not.
 */
export const PostStatusCell: FC<Props> = ({ post }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const retry = useRetryMarketingPost(workspaceSlug);
  const { failed, published } = splitTargets(post);
  const total = post.targets.length;

  const label =
    post.status === "FAILED" && published.length > 0
      ? t("marketing.posts.status.partial", { failed: failed.length, total })
      : t(`marketing.posts.status.${post.status}`);
  const badge = (
    <StatusBadge
      color={MARKETING_POST_STATUS_COLOR[post.status]}
      className="whitespace-nowrap"
    >
      {label}
    </StatusBadge>
  );
  if (post.status !== "PUBLISHED" && post.status !== "FAILED") return badge;

  const handleRetry = async () => {
    try {
      await retry.mutateAsync(post.id);
      toast.success(t("marketing.posts.retry.done"));
    } catch {
      toast.error(t("marketing.posts.retry.failed"));
    }
  };
  const retryButton = (
    <Button
      size="small"
      variant="transparent"
      onClick={handleRetry}
      isLoading={retry.isPending}
    >
      <IconRefresh className="size-4" />
      {t("marketing.posts.retry.action")}
    </Button>
  );

  return (
    <RadixPopover.Root>
      <RadixPopover.Trigger
        className="rounded-md outline-none focus-visible:shadow-borders-focus"
        aria-label={t("marketing.posts.results")}
        // The row opens the post; the badge opens only its results.
        onClick={(event) => event.stopPropagation()}
      >
        {badge}
      </RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align="start"
          sideOffset={6}
          collisionPadding={8}
          onClick={(event) => event.stopPropagation()}
          className="bg-ui-bg-base text-ui-fg-base shadow-elevation-flyout z-50 flex w-80 flex-col overflow-hidden rounded-lg py-1 outline-none"
        >
          <span className="txt-compact-xsmall text-ui-fg-subtle px-3 pt-2 pb-1">
            {t("marketing.posts.publishedOf", {
              published: published.length,
              total,
            })}
          </span>
          <div className="divide-ui-border-base flex max-h-80 flex-col divide-y overflow-y-auto">
            {[...failed, ...published].map((target) => (
              <PostTargetRow key={target.accountId} target={target} />
            ))}
          </div>
          {failed.length > 0 && (
            <div className="border-ui-border-base flex items-center justify-between gap-x-2 border-t px-3 pt-2 pb-1">
              <span className="txt-compact-xsmall text-ui-fg-subtle">
                {t("marketing.posts.retry.hint", { count: failed.length })}
              </span>
              {retryButton}
            </div>
          )}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
};
