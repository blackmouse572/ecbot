import {
  IconHeart,
  IconMessageCircle,
  IconRepeat,
  IconSend,
} from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PreviewAvatar } from "./preview-avatar";
import { PreviewText } from "./preview-text";
import type { PreviewCardProps } from "./types";

/** How a Threads post looks: the words first, photos in a row under them. */
export const ThreadsPreview: FC<PreviewCardProps> = ({
  name,
  text,
  imageUrls,
  time,
  writing,
}) => {
  const { t } = useTranslation();
  return (
    <div className="bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest flex gap-x-3 rounded-lg p-4">
      <PreviewAvatar name={name} className="size-9" />
      <div className="flex min-w-0 flex-1 flex-col gap-y-1">
        <div className="flex items-center gap-x-2">
          <span className="txt-compact-small-plus truncate">{name}</span>
          <span className="txt-compact-small text-ui-fg-muted">{time}</span>
        </div>
        <PreviewText
          text={text}
          writing={writing}
          empty={t("marketing.compose.preview.noText")}
          className="txt-small"
        />
        {imageUrls.length > 0 && (
          <div className="-mr-4 mt-1.5 flex gap-x-1.5 overflow-hidden">
            {imageUrls.map((url) => (
              <img
                key={url}
                src={url}
                alt=""
                className="h-48 w-40 shrink-0 rounded-lg object-cover"
              />
            ))}
          </div>
        )}
        <div className="text-ui-fg-subtle mt-2 flex gap-x-4">
          <IconHeart size={19} />
          <IconMessageCircle size={19} />
          <IconRepeat size={19} />
          <IconSend size={19} />
        </div>
      </div>
    </div>
  );
};
