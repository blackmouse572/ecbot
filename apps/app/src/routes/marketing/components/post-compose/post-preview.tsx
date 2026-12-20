import { PlainTextEditor } from "@/components/common/plain-text-editor";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import {
  useMarketingPostVariants,
  type MarketingPostPlatform,
} from "@/hooks/api/marketing-posts";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { readApiError } from "@/libs/api-error";
import { PencilSquare } from "@medusajs/icons";
import { Button, clx, Tabs, Text, toast } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import {
  MARKETING_DRAFT_TONES,
  MARKETING_POST_LIMIT,
  MARKETING_POST_PLATFORM_LABEL,
} from "../../constants";
import { SendRewriteActions } from "../../marketing-send-create/components/send-rewrite-actions";
import type { PostProblem } from "./utils";

/** The account type whose icon stands for each channel. */
const ICON = {
  FACEBOOK: "FACEBOOK_PAGE",
  INSTAGRAM: "INSTAGRAM_PAGE",
  THREADS: "THREADS_ACCOUNT",
  TELEGRAM: "TELEGRAM_BOT",
} as const;

type PostPreviewProps = {
  platforms: MarketingPostPlatform[];
  /** The first chosen account's name on each channel, for the card. */
  accountNames: Partial<Record<MarketingPostPlatform, string>>;
  counts: Partial<Record<MarketingPostPlatform, number>>;
  text: string;
  imageUrls: string[];
  variants: Record<string, string>;
  problems: PostProblem[];
  onVariant: (platform: MarketingPostPlatform, text: string | null) => void;
};

/** Xem trước: the post as each channel shows it, and its own version. */
export const PostPreview: FC<PostPreviewProps> = ({
  platforms,
  accountNames,
  counts,
  text,
  imageUrls,
  variants,
  problems,
  onVariant,
}) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const write = useMarketingPostVariants(workspaceSlug);
  const [picked, setPicked] = useState<MarketingPostPlatform>();
  const [editing, setEditing] = useState(false);
  const [tone, setTone] =
    useState<(typeof MARKETING_DRAFT_TONES)[number]>("FRIENDLY");

  if (!platforms.length) {
    return (
      <div className="bg-ui-bg-subtle border-ui-border-strong flex min-h-[320px] items-center justify-center rounded-lg border border-dashed p-6">
        <Text size="small" className="text-ui-fg-muted text-center">
          {t("marketing.compose.preview.empty")}
        </Text>
      </div>
    );
  }

  const platform = picked && platforms.includes(picked) ? picked : platforms[0];
  const own = variants[platform];
  // An emptied version stays the channel's own while it is being edited;
  // saved empty, the channel posts the shared text.
  const shown = own || text;
  const limit = MARKETING_POST_LIMIT[platform];
  const mine = problems.filter((problem) => problem.platform === platform);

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
      <Tabs
        value={platform}
        onValueChange={(value) => {
          setPicked(value as MarketingPostPlatform);
          setEditing(false);
        }}
      >
        <Tabs.List>
          {platforms.map((value) => (
            <Tabs.Trigger key={value} value={value} className="gap-x-1.5">
              <PlatformIcon type={ICON[value]} size={14} />
              {MARKETING_POST_PLATFORM_LABEL[value]}
              {(counts[value] ?? 0) > 1 && (
                <span className="text-ui-fg-muted tabular-nums">
                  {counts[value]}
                </span>
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>

      <div className="bg-ui-bg-base shadow-elevation-card-rest flex flex-col gap-y-3 rounded-lg p-4">
        <div className="flex items-center gap-x-2">
          <PlatformIcon type={ICON[platform]} size={20} />
          <div className="flex min-w-0 flex-1 flex-col">
            <Text size="small" weight="plus" className="truncate">
              {accountNames[platform]}
            </Text>
            <Text size="xsmall" className="text-ui-fg-muted">
              {own
                ? t("marketing.compose.preview.own", {
                    channel: MARKETING_POST_PLATFORM_LABEL[platform],
                  })
                : t("marketing.compose.preview.shared")}
            </Text>
          </div>
          {!editing && (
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
        {imageUrls.length > 0 && (
          <div
            className={clx(
              "grid gap-1 overflow-hidden rounded-md",
              imageUrls.length > 1 && "grid-cols-2",
            )}
          >
            {imageUrls.slice(0, 4).map((url) => (
              <img
                key={url}
                src={url}
                alt=""
                className="aspect-square w-full object-cover"
              />
            ))}
          </div>
        )}
        {editing ? (
          <div className="flex flex-col gap-y-2">
            <PlainTextEditor
              label={t("marketing.compose.preview.editLabel", {
                channel: MARKETING_POST_PLATFORM_LABEL[platform],
              })}
              value={own ?? text}
              onChange={(value) => onVariant(platform, value)}
              onBlur={() => {}}
              className="[&_.ProseMirror]:min-h-40"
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
          <Text
            size="small"
            className="text-ui-fg-base whitespace-pre-wrap break-words"
          >
            {shown || (
              <span className="text-ui-fg-muted">
                {t("marketing.compose.preview.noText")}
              </span>
            )}
          </Text>
        )}
        <Text
          size="xsmall"
          className={clx(
            "self-end tabular-nums",
            shown.length > limit.maxText
              ? "text-ui-fg-error"
              : "text-ui-fg-muted",
          )}
        >
          {shown.length}/{limit.maxText}
        </Text>
      </div>
      {mine.map((problem) => (
        <Text key={problem.kind} size="small" className="text-ui-fg-error">
          {t(`marketing.compose.problems.${problem.kind}`, {
            channel: MARKETING_POST_PLATFORM_LABEL[platform],
            max: limit.maxText,
          })}
        </Text>
      ))}
    </div>
  );
};
