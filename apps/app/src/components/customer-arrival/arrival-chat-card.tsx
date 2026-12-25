import { Dither } from "@/components/common/dither/dither";
import { useDate } from "@/hooks/use-date";
import type { CustomerArrivalGetResponseDto } from "@repo/client";
import { clx, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ArrivalIcon } from "./arrival-icon";
import { ARRIVAL_KIND_STYLE } from "./constants";
import { useArrivalText } from "./use-arrival-text";

type Props = { arrival: CustomerArrivalGetResponseDto };

const CARD =
  "border-ui-border-base bg-ui-bg-subtle relative isolate mx-auto my-2 flex w-full max-w-sm items-center gap-x-3 overflow-hidden rounded-lg border p-3";

/**
 * The card in the chat where the customer arrived from an ad, page or post.
 * When the platform gave a web address for the ad or post, the whole card
 * opens it.
 */
export const ArrivalChatCard: FC<Props> = ({ arrival }) => {
  const { t } = useTranslation();
  const text = useArrivalText()(arrival);
  const { getShortDate } = useDate();
  const { icon: KindIcon, tone } = ARRIVAL_KIND_STYLE[arrival.kind];
  const url =
    (arrival.kind === "AD" || arrival.kind === "POST") &&
    /^https?:\/\//.test(arrival.detail.url ?? "")
      ? arrival.detail.url
      : undefined;

  const body = (
    <>
      {/* From the bottom-right corner, the empty end of the title line. */}
      {tone && <Dither tone={tone} cy="100%" rx={140} ry={56} />}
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
      </div>
    </>
  );

  if (!url) return <div className={CARD}>{body}</div>;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      title={t(
        arrival.kind === "AD"
          ? "customerArrival.viewAd"
          : "customerArrival.viewPost",
      )}
      className={clx(
        CARD,
        "hover:bg-ui-bg-subtle-hover focus-visible:shadow-borders-focus outline-none transition-colors",
      )}
    >
      {body}
    </a>
  );
};
