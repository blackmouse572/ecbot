import { useDate } from "@/hooks/use-date";
import type { CustomerArrivalGetResponseDto } from "@repo/client";
import { Text } from "@medusajs/ui";
import { IconExternalLink } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ArrivalIcon } from "./arrival-icon";
import { ARRIVAL_KIND_STYLE } from "./constants";
import { useArrivalText } from "./use-arrival-text";

type Props = { arrival: CustomerArrivalGetResponseDto };

/** The card in the chat where the customer arrived from an ad, page or post. */
export const ArrivalChatCard: FC<Props> = ({ arrival }) => {
  const { t } = useTranslation();
  const text = useArrivalText()(arrival);
  const { getShortDate } = useDate();
  const { icon: KindIcon } = ARRIVAL_KIND_STYLE[arrival.kind];
  // A link from the platform, shown only when it is a web address.
  const url = /^https?:\/\//.test(arrival.detail.url ?? "")
    ? arrival.detail.url
    : undefined;

  return (
    <div className="bg-ui-bg-base shadow-borders-base mx-auto my-2 flex w-full max-w-sm items-center gap-x-3 rounded-lg px-3 py-2.5">
      <ArrivalIcon kind={arrival.kind} photoUrl={arrival.detail.photoUrl} />
      <div className="flex min-w-0 flex-col">
        <Text
          size="xsmall"
          className="text-ui-fg-subtle flex items-center gap-x-1"
        >
          <KindIcon size={12} aria-hidden />
          {text.event} · {getShortDate(arrival.createdAt)}
        </Text>
        <Text size="small" weight="plus" className="line-clamp-2">
          {text.title}
        </Text>
        {url && (arrival.kind === "AD" || arrival.kind === "POST") && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="txt-compact-xsmall text-ui-fg-interactive hover:text-ui-fg-interactive-hover flex items-center gap-x-1 self-start"
          >
            {t(
              arrival.kind === "AD"
                ? "customerArrival.viewAd"
                : "customerArrival.viewPost",
            )}
            <IconExternalLink size={12} aria-hidden />
          </a>
        )}
      </div>
    </div>
  );
};
