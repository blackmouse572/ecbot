import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { IconPhoto } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";

type Props = { post: MarketingPostGetResponseDto };

/** Bài: the first picture, the start of the text, and where it goes. */
export const PostTitleCell: FC<Props> = ({ post }) => {
  const { t } = useTranslation();
  const image = post.imageUrls[0];
  const versions = Object.keys(post.variants ?? {}).length;
  const accounts = post.targets.length;

  return (
    <div className="flex min-w-0 items-center gap-x-3 py-2">
      <div className="bg-ui-bg-component border-ui-border-base flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md border">
        {image ? (
          <img src={image} alt="" className="size-full object-cover" />
        ) : (
          <IconPhoto className="text-ui-fg-muted size-4" />
        )}
      </div>
      <div className="flex min-w-0 flex-col">
        <span className="txt-compact-small-plus text-ui-fg-base truncate">
          {post.text.split("\n")[0]}
        </span>
        <span className="txt-compact-small text-ui-fg-subtle truncate">
          {accounts === 0
            ? t("marketing.posts.noAccounts")
            : versions > 0
              ? t("marketing.posts.versions", { count: versions, accounts })
              : t("marketing.posts.accounts", { count: accounts })}
        </span>
      </div>
    </div>
  );
};
