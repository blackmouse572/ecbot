import { PlainTextEditor } from "@/components/common/plain-text-editor";
import { DitherWave } from "@/components/common/dither/dither-wave";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import {
  useMarketingPostVariants,
  type MarketingPostPlatform,
} from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { PencilSquare, Sparkles, Spinner } from "@medusajs/icons";
import { Button, clx, Text, toast } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import {
  MARKETING_DRAFT_TONES,
  MARKETING_POST_LIMIT,
  MARKETING_POST_PLATFORM_LABEL,
} from "../../constants";
import { SendRewriteActions } from "../../marketing-send-create/components/send-rewrite-actions";
import { FacebookPreview } from "./preview/facebook-preview";
import { InstagramPreview } from "./preview/instagram-preview";
import { TelegramPreview } from "./preview/telegram-preview";
import { ThreadsPreview } from "./preview/threads-preview";
import type { PreviewCardProps } from "./preview/types";
import type { PostProblem } from "./utils";

/** The account type whose icon stands for each channel. */
const ICON = {
  FACEBOOK: "FACEBOOK_PAGE",
  INSTAGRAM: "INSTAGRAM_PAGE",
  THREADS: "THREADS_ACCOUNT",
  TELEGRAM: "TELEGRAM_BOT",
} as const;

const CARD: Record<MarketingPostPlatform, FC<PreviewCardProps>> = {
  FACEBOOK: FacebookPreview,
  INSTAGRAM: InstagramPreview,
  THREADS: ThreadsPreview,
  TELEGRAM: TelegramPreview,
};

type PostPreviewProps = {
  platforms: MarketingPostPlatform[];
  /** The first chosen account's name on each channel, for the card. */
  accountNames: Partial<Record<MarketingPostPlatform, string>>;
  counts: Partial<Record<MarketingPostPlatform, number>>;
  text: string;
  imageUrls: string[];
  variants: Record<string, string>;
  problems: PostProblem[];
  /** "Vừa xong" or the scheduled time, as the feed would show it. */
  time: string;
  /** AI is writing every channel's version. */
  writing: boolean;
  onVariant: (platform: MarketingPostPlatform, text: string | null) => void;
};

/** Xem trước: the post as each channel's feed shows it, and its own version. */
export const PostPreview: FC<PostPreviewProps> = ({
  platforms,
  accountNames,
  counts,
  text,
  imageUrls,
  variants,
  problems,
  time,
  writing: writingAll,
  onVariant,
}) => {
  const { t, i18n } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const write = useMarketingPostVariants(workspaceSlug);
  const [picked, setPicked] = useState<MarketingPostPlatform>();
  const [editing, setEditing] = useState(false);
  const [tone, setTone] =
    useState<(typeof MARKETING_DRAFT_TONES)[number]>("FRIENDLY");

  const head = (canEdit: boolean) => (
    <div className="flex h-8 items-center justify-between">
      <Text size="small" weight="plus">
        {t("marketing.compose.preview.title")}
      </Text>
      {canEdit && (
        <Button
          size="small"
          variant="secondary"
          type="button"
          onClick={() => setEditing(true)}
        >
          <PencilSquare />
          {t("marketing.compose.preview.edit")}
        </Button>
      )}
    </div>
  );

  if (!platforms.length) {
    return (
      <div className="flex flex-col gap-y-3">
        {head(false)}
        <div className="border-ui-border-strong flex min-h-[320px] items-center justify-center rounded-lg border border-dashed p-6">
          <Text size="small" className="text-ui-fg-muted text-center">
            {t("marketing.compose.preview.empty")}
          </Text>
        </div>
      </div>
    );
  }

  const platform = picked && platforms.includes(picked) ? picked : platforms[0];
  const channel = MARKETING_POST_PLATFORM_LABEL[platform];
  const own = variants[platform];
  // An emptied version stays the channel's own while it is being edited;
  // saved empty, the channel posts the shared text.
  const shown = own || text;
  const limit = MARKETING_POST_LIMIT[platform];
  const mine = problems.filter((problem) => problem.platform === platform);
  const writing = writingAll || write.isPending;
  const Card = CARD[platform];

  const rewrite = async (
    how: "DIFFERENT" | "LONGER" | "SHORTER",
    nextTone?: typeof tone,
  ) => {
    if (nextTone) setTone(nextTone);
    try {
      const written = await write.mutateAsync({
        text,
        platforms: [platform],
        previous: shown,
        rewrite: how,
        tone: nextTone ?? tone,
      });
      if (written[platform]) onVariant(platform, written[platform]);
    } catch (error) {
      toast.error(
        readApiError(error).message ?? t("marketing.compose.ai.failed"),
      );
    }
  };

  return (
    <div className="flex flex-col gap-y-3">
      {head(!editing && !writing)}
      <div
        role="tablist"
        aria-label={t("marketing.compose.preview.title")}
        className="bg-ui-bg-component shadow-borders-base flex gap-x-1 self-start rounded-full p-0.5"
      >
        {platforms.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={value === platform}
            onClick={() => {
              setPicked(value);
              setEditing(false);
            }}
            className={clx(
              "txt-compact-small-plus focus-visible:shadow-borders-focus flex h-7 items-center gap-x-1.5 rounded-full px-2.5 outline-none transition-[background-color,color,box-shadow] duration-200 ease-out",
              value === platform
                ? "bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest"
                : "text-ui-fg-subtle hover:text-ui-fg-base",
            )}
          >
            <PlatformIcon type={ICON[value]} size={14} />
            {MARKETING_POST_PLATFORM_LABEL[value]}
            {(counts[value] ?? 0) > 1 && (
              <span className="text-ui-fg-muted tabular-nums">
                {counts[value]}
              </span>
            )}
            {writingAll ? (
              <Spinner className="text-ui-tag-purple-icon size-3 animate-spin" />
            ) : (
              variants[value] && (
                <span
                  title={t("marketing.compose.preview.own", {
                    channel: MARKETING_POST_PLATFORM_LABEL[value],
                  })}
                  className="bg-ui-tag-purple-icon size-1.5 rounded-full"
                />
              )
            )}
          </button>
        ))}
      </div>

      {editing ? (
        <div className="bg-ui-bg-base shadow-elevation-card-rest animate-reveal flex flex-col gap-y-2 rounded-lg p-3">
          <PlainTextEditor
            label={t("marketing.compose.preview.editLabel", { channel })}
            value={own ?? text}
            onChange={(value) => onVariant(platform, value)}
            onBlur={() => {}}
            className="[&_.ProseMirror]:min-h-48"
          />
          <div className="flex flex-wrap items-center gap-1">
            <SendRewriteActions
              tone={tone}
              disabled={write.isPending || !text.trim()}
              onRewrite={(how, nextTone) => void rewrite(how, nextTone)}
            />
            <div className="flex-1" />
            {own !== undefined && (
              <Button
                size="small"
                variant="transparent"
                type="button"
                onClick={() => onVariant(platform, null)}
              >
                {t("marketing.compose.preview.useShared")}
              </Button>
            )}
            <Button
              size="small"
              variant="secondary"
              type="button"
              onClick={() => setEditing(false)}
            >
              {t("marketing.compose.preview.done")}
            </Button>
          </div>
        </div>
      ) : (
        <div key={platform} className="animate-reveal relative isolate">
          <Card
            name={accountNames[platform] ?? channel}
            text={shown}
            imageUrls={imageUrls}
            time={time}
            writing={writing}
          />
          {writing && (
            <div className="absolute inset-0 overflow-hidden rounded-lg">
              <DitherWave />
              <span className="bg-ui-bg-base/90 shadow-elevation-flyout txt-compact-small-plus absolute top-1/2 left-1/2 flex h-8 -translate-x-1/2 -translate-y-1/2 items-center gap-x-2 whitespace-nowrap rounded-full px-3.5">
                <Sparkles className="text-ui-tag-purple-icon" />
                <span className="shimmer">
                  {t("marketing.compose.ai.writingFor", { channel })}
                </span>
              </span>
            </div>
          )}
        </div>
      )}

      <Text
        size="xsmall"
        className={clx(
          "tabular-nums",
          shown.length > limit.maxText
            ? "text-ui-fg-error"
            : "text-ui-fg-muted",
        )}
      >
        {t(
          own
            ? "marketing.compose.preview.ownCount"
            : "marketing.compose.preview.sharedCount",
          {
            channel,
            count: shown.length.toLocaleString(i18n.language),
            max: limit.maxText.toLocaleString(i18n.language),
          },
        )}
      </Text>
      {mine.map((problem) => (
        <Text key={problem.kind} size="small" className="text-ui-fg-error">
          {t(`marketing.compose.problems.${problem.kind}`, {
            channel,
            max: limit.maxText,
          })}
        </Text>
      ))}
    </div>
  );
};
