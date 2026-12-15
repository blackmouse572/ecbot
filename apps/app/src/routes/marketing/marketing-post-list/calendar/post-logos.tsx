import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { channelGroups } from "../utils";
import { CARD_LOGOS } from "./constants";

type Props = {
  post: MarketingPostGetResponseDto;
  /** How many logos fit; the rest of the accounts become "+N". */
  max?: number;
  className?: string;
};

/**
 * Where a post goes, small enough for a calendar card: one logo per kind of
 * channel, overlapping, then "+N" for every account past them.
 */
export const PostLogos: FC<Props> = ({ post, max = CARD_LOGOS, className }) => {
  const { t } = useTranslation();
  const groups = channelGroups(post.targets);
  const shown = groups.slice(0, max);
  const rest = post.targets.length - shown.length;
  if (!post.targets.length) return null;

  return (
    <span
      className={clx("flex shrink-0 items-center", className)}
      title={t("marketing.posts.accounts", { count: post.targets.length })}
    >
      <span className="flex items-center -space-x-1">
        {shown.map(({ type }) => (
          <span
            key={type}
            className="bg-ui-bg-base flex rounded-full ring-1 ring-ui-bg-base"
          >
            <PlatformIcon type={type} size={14} />
          </span>
        ))}
      </span>
      {rest > 0 && (
        <span className="txt-compact-xsmall text-ui-fg-muted ml-0.5 tabular-nums">
          +{rest}
        </span>
      )}
    </span>
  );
};
