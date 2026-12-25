import type { CustomerArrivalGetResponseDto } from "@repo/client";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ARRIVAL_REFERRER_NAMES } from "./constants";

const KEY = "customerArrival";

/**
 * The words for one arrival: `title` names the ad, page, post or code,
 * `kind` the kind with the site before it ("Website, từ Google"), and
 * `event` what the customer did, for the card in the chat.
 */
export const useArrivalText = () => {
  const { t } = useTranslation();

  return useCallback(
    (
      arrival: Pick<
        CustomerArrivalGetResponseDto,
        "kind" | "key" | "label" | "detail"
      >,
    ) => {
      const { kind, label, detail } = arrival;
      const page = `${detail.host ?? ""}${detail.page ?? ""}`;
      const from =
        detail.from && detail.from !== "direct"
          ? Object.hasOwn(ARRIVAL_REFERRER_NAMES, detail.from)
            ? ARRIVAL_REFERRER_NAMES[detail.from]
            : detail.from
          : undefined;
      const story = detail.story === "mention" ? "mention" : "reply";

      const title = {
        AD: label || t(`${KEY}.title.ad`),
        WEBSITE: label || page || t(`${KEY}.title.website`),
        POST: label || t(`${KEY}.title.post`),
        STORY: t(`${KEY}.title.story.${story}`),
        LINK: t(`${KEY}.title.link`, { code: label ?? arrival.key }),
        DIRECT: t(`${KEY}.title.direct`),
      }[kind];

      const kindLabel = t(`${KEY}.kind.${kind}`);

      return {
        title,
        kind: from
          ? t(`${KEY}.kindFrom`, { kind: kindLabel, from })
          : kindLabel,
        event: from
          ? t(`${KEY}.event.WEBSITE_FROM`, { from })
          : kind === "STORY"
            ? t(`${KEY}.event.STORY.${story}`)
            : t(`${KEY}.event.${kind}`),
      };
    },
    [t],
  );
};
