import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import { Button, Text } from "@medusajs/ui";
import { IconSparkles } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useSuggestionActions } from "../use-suggestion-actions";
import { channelGroups } from "../utils";

type Props = { post: MarketingPostGetResponseDto };

/** One Gợi ý: why the bot wrote it, the post, and Duyệt / Sửa / Bỏ qua. */
export const SuggestionCard: FC<Props> = ({ post }) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const { at, canApprove, approve, skip, approving, skipping } =
    useSuggestionActions(post);

  return (
    <article className="bg-ui-bg-base shadow-elevation-card-rest flex flex-col overflow-hidden rounded-lg">
      {post.reason && (
        <div className="bg-ui-bg-component text-ui-fg-subtle flex items-start gap-x-2 px-4 py-2.5">
          <IconSparkles className="mt-0.5 size-4 shrink-0" />
          <Text size="small">{post.reason}</Text>
        </div>
      )}
      {post.imageUrls[0] && (
        <img
          src={post.imageUrls[0]}
          alt=""
          className="aspect-[4/3] w-full object-cover"
        />
      )}
      <div className="flex flex-1 flex-col gap-y-3 p-4">
        <Text
          size="small"
          className="text-ui-fg-base line-clamp-6 whitespace-pre-wrap break-words"
        >
          {post.text}
        </Text>
        <div className="mt-auto flex items-center gap-x-2">
          {channelGroups(post.targets).map(({ type, count }) => (
            <span
              key={type}
              className="txt-compact-small text-ui-fg-subtle flex items-center gap-x-1 tabular-nums"
            >
              <PlatformIcon type={type} size={16} />
              {count > 1 && count}
            </span>
          ))}
          {at && (
            <Text size="small" className="text-ui-fg-subtle ml-auto">
              {t("marketing.suggestions.at", {
                day: formatDate(at, "EEEE d/M"),
                time: formatDate(at, "HH:mm"),
              })}
            </Text>
          )}
        </div>
      </div>
      <div className="border-ui-border-base flex items-center gap-x-2 border-t px-4 py-3">
        <Button
          size="small"
          variant="transparent"
          type="button"
          isLoading={skipping}
          onClick={() => void skip()}
        >
          {t("marketing.suggestions.skip")}
        </Button>
        <div className="flex-1" />
        <Button size="small" variant="secondary" asChild>
          <Link to={`${post.id}/edit`}>{t("marketing.suggestions.edit")}</Link>
        </Button>
        {canApprove && (
          <Button
            size="small"
            type="button"
            isLoading={approving}
            onClick={() => void approve()}
          >
            {t("marketing.suggestions.approve")}
          </Button>
        )}
      </div>
    </article>
  );
};
