import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { clx, InlineTip, Tabs, Text } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import {
  MARKETING_PREVIEW_CHANNELS,
  MARKETING_PREVIEW_CHAT,
} from "../../constants";
import type { MarketingButtonFormData } from "../../schemas";

type PreviewChannel = (typeof MARKETING_PREVIEW_CHANNELS)[number];

type MessagePreviewProps = {
  text: string;
  buttons: MarketingButtonFormData[];
};

/**
 * "Xem trước": the message as one customer gets it on each channel, drawn
 * the way that channel's chat draws it. Messenger and Instagram show the
 * buttons; Zalo gets link lines.
 */
export const MessagePreview: FC<MessagePreviewProps> = ({ text, buttons }) => {
  const { t } = useTranslation();
  const [channel, setChannel] = useState<PreviewChannel>("FACEBOOK_PAGE");

  const filled = text
    .replaceAll("{name}", t("marketing.custom.message.previewName"))
    .replaceAll("{product}", t("marketing.custom.message.previewProduct"));

  const named = buttons.filter((b) => b.label.trim());
  const isZalo = channel === "ZALO_PAGE";
  const links = named.filter((b) => b.kind === "URL" && b.value.trim());
  const chat = MARKETING_PREVIEW_CHAT[channel];

  return (
    <div className="flex flex-col gap-y-3">
      <Text size="small" weight="plus">
        {t("marketing.custom.message.preview")}
      </Text>
      <Tabs
        value={channel}
        // SAFETY: the triggers are MARKETING_PREVIEW_CHANNELS.
        onValueChange={(value) => setChannel(value as PreviewChannel)}
      >
        <Tabs.List>
          {MARKETING_PREVIEW_CHANNELS.map((value) => (
            <Tabs.Trigger key={value} value={value} className="gap-x-1.5">
              <PlatformIcon type={value} />
              {channelOf(value).label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>
      <div
        data-testid="message-preview"
        data-channel={channel}
        className={clx("shadow-borders-base rounded-xl px-3 py-4", chat.chat)}
      >
        <div className="flex items-end gap-x-2">
          {/* The message comes from the shop's page on this channel. */}
          <PlatformIcon type={channel} size={24} className="shrink-0" />
          <div className="flex max-w-[240px] flex-col gap-y-1">
            <div
              className={clx(
                "txt-small whitespace-pre-wrap px-3 py-2",
                chat.bubble,
              )}
            >
              {filled.trim() || " "}
              {isZalo &&
                links.map((b, i) => (
                  <span key={i} className="mt-2 block">
                    {`${b.label}: ${b.value}`}
                  </span>
                ))}
            </div>
            {!isZalo && named.length > 0 && (
              <div className={chat.buttons}>
                {named.map((b, i) => (
                  <span
                    key={i}
                    className={clx(
                      "txt-compact-small-plus block px-3 py-2 text-center",
                      chat.button,
                    )}
                  >
                    {b.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      {isZalo && named.length > 0 && (
        <InlineTip label={t("marketing.custom.message.zaloLabel")}>
          {t("marketing.custom.message.zalo")}
        </InlineTip>
      )}
    </div>
  );
};
