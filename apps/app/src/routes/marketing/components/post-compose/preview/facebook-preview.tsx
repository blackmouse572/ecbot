import { clx } from "@medusajs/ui";
import {
  IconDots,
  IconMessageCircle,
  IconShare3,
  IconThumbUp,
  IconWorld,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PreviewAvatar } from "./preview-avatar";
import { PreviewText } from "./preview-text";
import type { PreviewCardProps } from "./types";

/** Facebook's grid: one photo whole, two side by side, three as one big and two small, four or more as 2x2 with "+N". */
const Photos: FC<{ urls: string[] }> = ({ urls }) => {
  if (!urls.length) return null;
  const shown = urls.slice(0, 4);
  const extra = urls.length - shown.length;
  return (
    <div
      className={clx(
        "grid gap-0.5",
        shown.length === 1 && "grid-cols-1",
        shown.length === 2 && "aspect-[2/1] grid-cols-2",
        shown.length === 3 && "aspect-[4/3] grid-cols-[2fr_1fr] grid-rows-2",
        shown.length === 4 && "aspect-square grid-cols-2 grid-rows-2",
      )}
    >
      {shown.map((url, index) => (
        <div
          key={url}
          className={clx(
            "relative overflow-hidden",
            shown.length === 3 && index === 0 && "row-span-2",
          )}
        >
          <img
            src={url}
            alt=""
            className={clx(
              "size-full object-cover",
              shown.length === 1 && "max-h-[420px]",
            )}
          />
          {extra > 0 && index === 3 && (
            <span className="txt-xlarge-plus absolute inset-0 flex items-center justify-center bg-black/50 text-white">
              +{extra}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

const ACTIONS = [
  { icon: IconThumbUp, key: "like" },
  { icon: IconMessageCircle, key: "comment" },
  { icon: IconShare3, key: "share" },
] as const;

/** How a Facebook Page post looks in the feed. */
export const FacebookPreview: FC<PreviewCardProps> = ({
  name,
  text,
  imageUrls,
  time,
  writing,
}) => {
  const { t } = useTranslation();
  return (
    <div className="bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest overflow-hidden rounded-lg">
      <div className="flex items-center gap-x-2.5 px-4 pt-3 pb-2">
        <PreviewAvatar name={name} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="txt-compact-medium-plus truncate">{name}</span>
          <span className="txt-compact-small text-ui-fg-muted flex items-center gap-x-1">
            {time} · <IconWorld size={12} />
          </span>
        </div>
        <IconDots size={20} className="text-ui-fg-muted" />
      </div>
      <PreviewText
        text={text}
        maxChars={240}
        maxLines={4}
        more={t("marketing.compose.preview.facebookMore")}
        writing={writing}
        empty={t("marketing.compose.preview.noText")}
        className="txt-medium px-4 pb-3"
      />
      <Photos urls={imageUrls} />
      <div className="text-ui-fg-subtle txt-compact-small-plus border-ui-border-base mx-4 flex justify-around border-t py-1">
        {ACTIONS.map(({ icon: Icon, key }) => (
          <span key={key} className="flex h-9 items-center gap-x-1.5">
            <Icon size={18} />
            {t(`marketing.compose.preview.${key}`)}
          </span>
        ))}
      </div>
    </div>
  );
};
