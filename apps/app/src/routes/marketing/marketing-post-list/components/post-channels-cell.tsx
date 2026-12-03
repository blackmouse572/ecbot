import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { channelGroups } from "../utils";

type Props = { post: MarketingPostGetResponseDto };

/** Đăng lên: each kind of account once, with a count when there are more. */
export const PostChannelsCell: FC<Props> = ({ post }) => {
  const { t } = useTranslation();
  if (!post.targets.length) {
    return (
      <span className="txt-compact-small text-ui-fg-muted">
        {t("marketing.posts.notChosen")}
      </span>
    );
  }

  return (
    <div className="flex items-center gap-x-2">
      {channelGroups(post.targets).map(({ type, count }) => (
        <span
          key={type}
          className="txt-compact-small text-ui-fg-subtle flex items-center gap-x-1 tabular-nums"
        >
          <PlatformIcon type={type} size={16} />
          {count > 1 && count}
        </span>
      ))}
    </div>
  );
};
