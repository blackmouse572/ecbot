import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { MarketingPostTargetResponseDto } from "@/hooks/api/marketing-posts";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Button } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MARKETING_POST_ENABLE_PLATFORM } from "../../constants";
import { EnablePostingButton } from "./enable-posting-button";

type Props = { target: MarketingPostTargetResponseDto };

/** One account in the result popover: Xem bài, or why it failed and the fix. */
export const PostTargetRow: FC<Props> = ({ target }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const failed = target.status === "FAILED";
  const enablePlatform =
    target.errorCode === "NEEDS_PERMISSION"
      ? MARKETING_POST_ENABLE_PLATFORM[
          target.accountType as keyof typeof MARKETING_POST_ENABLE_PLATFORM
        ]
      : undefined;

  return (
    <div className="flex items-start gap-x-2 px-3 py-2">
      <PlatformIcon type={target.accountType} size={16} className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-y-1">
        <div className="flex items-center justify-between gap-x-2">
          <span className="txt-compact-small-plus text-ui-fg-base truncate">
            {target.accountName}
          </span>
          {target.permalink && (
            <a
              href={target.permalink}
              target="_blank"
              rel="noreferrer"
              className="txt-compact-small-plus text-ui-fg-interactive hover:text-ui-fg-interactive-hover shrink-0"
            >
              {t("marketing.posts.viewPost")}
            </a>
          )}
        </div>
        {failed && (
          <>
            <span className="txt-compact-small text-ui-fg-subtle">
              {t(`marketing.posts.error.${target.errorCode ?? "FAILED"}`, {
                channel: channelOf(target.accountType).label,
              })}
              {target.errorCode === "FAILED" && target.error
                ? ` (${target.error})`
                : ""}
            </span>
            {(enablePlatform ||
              target.errorCode === "NOT_CONNECTED" ||
              target.errorCode === "CHANNEL_NOT_SET") && (
              <div className="flex flex-wrap items-center gap-2">
                {enablePlatform && (
                  <EnablePostingButton
                    target={target}
                    platform={enablePlatform}
                  />
                )}
                {target.errorCode === "CHANNEL_NOT_SET" && (
                  <Button size="small" variant="secondary" asChild>
                    <Link
                      to={`/${workspaceSlug}/${ROUTES.Accounts}/${target.accountId}`}
                    >
                      {t("marketing.posts.chooseChannel")}
                    </Link>
                  </Button>
                )}
                {target.errorCode === "NOT_CONNECTED" && (
                  <Button size="small" variant="secondary" asChild>
                    <Link to={`/${workspaceSlug}/${ROUTES.Accounts}`}>
                      {t("marketing.posts.reconnect")}
                    </Link>
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
