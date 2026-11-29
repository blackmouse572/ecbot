import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { InlineTip, Tabs, Text } from "@medusajs/ui";
import { useState, type FC } from "react";
import { useTranslation } from "react-i18next";
import type { MarketingButtonFormData } from "../../schemas";

const CHANNELS = ["FACEBOOK_PAGE", "INSTAGRAM_PAGE", "ZALO_PAGE"] as const;

type PreviewChannel = (typeof CHANNELS)[number];

const LABEL: Record<PreviewChannel, string> = {
  FACEBOOK_PAGE: "Messenger",
  INSTAGRAM_PAGE: "Instagram",
  ZALO_PAGE: "Zalo OA",
};

type MessagePreviewProps = {
  text: string;
  buttons: MarketingButtonFormData[];
};

/**
 * "Xem trước": the message as one customer gets it on each channel.
 * Messenger and Instagram show the buttons; Zalo gets link lines.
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

  return (
    <div className="flex flex-col gap-y-3">
      <Text size="small" weight="plus">
        {t("marketing.custom.message.preview")}
      </Text>
      <Tabs
        value={channel}
        // SAFETY: the triggers are CHANNELS.
        onValueChange={(value) => setChannel(value as PreviewChannel)}
      >
        <Tabs.List>
          {CHANNELS.map((value) => (
            <Tabs.Trigger key={value} value={value} className="gap-x-1.5">
              <PlatformIcon type={value} />
              {LABEL[value]}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>
      <div className="bg-ui-bg-subtle shadow-borders-base flex flex-col gap-y-2 rounded-lg p-4">
        <div className="bg-ui-fg-interactive text-ui-fg-on-color txt-small max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3">
          {filled.trim() || " "}
          {isZalo &&
            links.map((b, i) => (
              <span key={i} className="block">
                {`${b.label}: ${b.value}`}
              </span>
            ))}
        </div>
        {!isZalo && named.length > 0 && (
          <div className="bg-ui-bg-base shadow-borders-base flex max-w-[85%] flex-col gap-y-1.5 rounded-xl p-2">
            {named.map((b, i) => (
              <span
                key={i}
                className="shadow-borders-base txt-compact-small-plus rounded-md py-1.5 text-center"
              >
                {b.label}
              </span>
            ))}
          </div>
        )}
      </div>
      {isZalo && named.length > 0 && (
        <InlineTip label={t("marketing.custom.message.zaloLabel")}>
          {t("marketing.custom.message.zalo")}
        </InlineTip>
      )}
    </div>
  );
};
