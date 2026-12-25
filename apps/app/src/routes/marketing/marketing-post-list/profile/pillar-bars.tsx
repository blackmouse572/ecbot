import type { MarketingProfileGetResponseDto } from "@/hooks/api/marketing-profile";
import { clx, Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { MARKETING_PILLAR_BAR_CLASS } from "../../constants";

type Pillar = MarketingProfileGetResponseDto["pillars"][number];
type Props = { pillars: Pillar[] };

const colour = (index: number) =>
  MARKETING_PILLAR_BAR_CLASS[index % MARKETING_PILLAR_BAR_CLASS.length];

/** Mục tiêu against what the last 30 days of posts were about. */
export const PillarBars: FC<Props> = ({ pillars }) => {
  const { t } = useTranslation();
  const posted = pillars.reduce((sum, p) => sum + p.posts, 0);
  const rows = [
    { key: "target", share: (p: Pillar) => p.target },
    {
      key: "posted",
      share: (p: Pillar) => (posted ? (p.posts / posted) * 100 : 0),
    },
  ] as const;

  return (
    <div className="flex flex-col gap-y-4 px-6 py-4">
      {rows.map(({ key, share }) => (
        <div key={key} className="grid grid-cols-[96px_1fr] items-center gap-3">
          <Text size="small" className="text-ui-fg-subtle">
            {t(`marketing.profile.pillars.${key}`)}
          </Text>
          <div className="bg-ui-bg-component flex h-2.5 overflow-hidden rounded-full">
            {pillars.map((pillar, index) => (
              <div
                key={pillar.name}
                className={clx("h-full", colour(index))}
                style={{ width: `${share(pillar)}%` }}
              />
            ))}
          </div>
        </div>
      ))}
      {!posted && (
        <Text size="xsmall" className="text-ui-fg-muted">
          {t("marketing.profile.pillars.noPosts")}
        </Text>
      )}
      <ul className="flex flex-col gap-y-2">
        {pillars.map((pillar, index) => (
          <li
            key={pillar.name}
            className="txt-compact-small flex items-center gap-x-2"
          >
            <span className={clx("size-2 rounded-full", colour(index))} />
            <span className="text-ui-fg-base flex-1 truncate">
              {pillar.name}
            </span>
            <span className="text-ui-fg-subtle tabular-nums">
              {t("marketing.profile.pillars.share", {
                target: pillar.target,
                posted: posted ? Math.round((pillar.posts / posted) * 100) : 0,
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
