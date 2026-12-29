import {
  IconBookmark,
  IconDots,
  IconHeart,
  IconMessageCircle,
  IconPhoto,
  IconSend,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PreviewAvatar } from "./preview-avatar";
import { PreviewText } from "./preview-text";
import type { PreviewCardProps } from "./types";

/** How an Instagram post looks: the first photo square, the caption under it. */
export const InstagramPreview: FC<PreviewCardProps> = ({
  name,
  text,
  imageUrls,
  writing,
}) => {
  const { t } = useTranslation();
  return (
    <div className="bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest overflow-hidden rounded-lg">
      <div className="flex items-center gap-x-2.5 px-3 py-2.5">
        <PreviewAvatar
          name={name}
          className="ring-ui-tag-orange-icon size-8 ring-2 ring-offset-2"
        />
        <span className="txt-compact-small-plus flex-1 truncate">{name}</span>
        <IconDots size={18} />
      </div>
      <div className="bg-ui-bg-component relative aspect-square">
        {imageUrls[0] ? (
          <img src={imageUrls[0]} alt="" className="size-full object-cover" />
        ) : (
          <span className="text-ui-fg-disabled flex size-full items-center justify-center">
            <IconPhoto size={40} stroke={1.5} />
          </span>
        )}
        {imageUrls.length > 1 && (
          <span className="txt-compact-xsmall-plus absolute top-3 right-3 rounded-full bg-black/60 px-2 py-0.5 text-white tabular-nums">
            1/{imageUrls.length}
          </span>
        )}
      </div>
      <div className="flex items-center gap-x-3.5 px-3 pt-2.5">
        <IconHeart size={22} />
        <IconMessageCircle size={22} />
        <IconSend size={22} />
        <span className="flex-1" />
        <IconBookmark size={22} />
      </div>
      <PreviewText
        text={text}
        maxChars={125}
        maxLines={2}
        more={t("marketing.compose.preview.instagramMore")}
        lead={<span className="font-semibold">{name} </span>}
        writing={writing}
        empty={t("marketing.compose.preview.noText")}
        className="txt-small px-3 pt-2 pb-3"
      />
    </div>
  );
};
