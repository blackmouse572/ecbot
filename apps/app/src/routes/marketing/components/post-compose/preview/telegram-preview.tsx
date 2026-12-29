import { clx } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { PreviewText } from "./preview-text";
import type { PreviewCardProps } from "./types";

/** How a Telegram channel post looks: a bubble, photos on top, the time in its corner. */
export const TelegramPreview: FC<PreviewCardProps> = ({
  name,
  text,
  imageUrls,
  time,
  writing,
}) => {
  const { t } = useTranslation();
  const shown = imageUrls.slice(0, 4);
  return (
    <div className="bg-ui-tag-blue-bg rounded-lg p-4">
      <div className="bg-ui-bg-base text-ui-fg-base shadow-elevation-card-rest max-w-[88%] overflow-hidden rounded-2xl rounded-bl-md">
        {shown.length > 0 && (
          <div
            className={clx("grid gap-0.5", shown.length > 1 && "grid-cols-2")}
          >
            {shown.map((url, index) => (
              <img
                key={url}
                src={url}
                alt=""
                className={clx(
                  "w-full object-cover",
                  shown.length === 1 && "max-h-72",
                  shown.length > 1 && "aspect-square",
                  // Three photos: one wide on top, two under it.
                  shown.length === 3 &&
                    index === 0 &&
                    "col-span-2 aspect-[2/1]",
                )}
              />
            ))}
          </div>
        )}
        <div className="flex flex-col gap-y-1 px-3 pt-2 pb-1.5">
          <span className="txt-compact-small-plus text-ui-fg-interactive truncate">
            {name}
          </span>
          <PreviewText
            text={text}
            writing={writing}
            empty={t("marketing.compose.preview.noText")}
            className="txt-small"
          />
          <span className="txt-compact-xsmall text-ui-fg-muted self-end">
            {time}
          </span>
        </div>
      </div>
    </div>
  );
};
