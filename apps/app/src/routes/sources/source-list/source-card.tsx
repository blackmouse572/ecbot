import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { TrackedLinkGetResponseDto } from "@/hooks/api/tracked-links";
import { Text } from "@medusajs/ui";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { SourceActiveSwitch } from "../components/source-active-switch";
import { SourceCloseRate } from "../components/source-close-rate";
import { SourceShareButton } from "../components/source-share-button";

type Props = {
  link: TrackedLinkGetResponseDto;
  /** The best close rate on the page, which fills its bar. */
  barMax: number;
  number: Intl.NumberFormat;
};

/**
 * One source on a phone: channel logo, name, what it is and where, its
 * switch; then the three counts and the close rate beside Chia sẻ.
 */
export const SourceCard: FC<Props> = ({ link, barMax, number }) => {
  const { t } = useTranslation();
  const stats = link.stats;
  const active = link.status === "ACTIVE";
  const share = active && (
    <SourceShareButton link={link} className="ms-auto shrink-0" />
  );
  const what = [
    t(`customerSources.kind.${link.kind}`),
    channelOf(link.account.type).label,
    ...(active ? [] : [t("customerSources.status.STOPPED")]),
  ].join(" · ");

  return (
    <div className="flex gap-x-3">
      <PlatformIcon
        type={link.account.type}
        size={24}
        className="mt-0.5 shrink-0"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-y-2">
        <div className="flex items-start justify-between gap-x-3">
          <div className="min-w-0">
            <p className="txt-compact-small-plus truncate">{link.name}</p>
            <Text size="small" className="text-ui-fg-subtle truncate">
              {what}
            </Text>
          </div>
          <SourceActiveSwitch link={link} hideLabel />
        </div>
        {stats?.newCustomers ? (
          <>
            <Text size="small" className="tabular-nums">
              {t("customerSources.card.counts", {
                newCustomers: number.format(stats.newCustomers),
                potential: number.format(stats.potentialCustomers),
                orders: number.format(stats.orders),
              })}
            </Text>
            <div className="flex min-h-8 items-center gap-x-3">
              <Text
                size="small"
                className="text-ui-fg-subtle whitespace-nowrap"
              >
                {t("customerSources.columns.closeRate")}
              </Text>
              <SourceCloseRate stats={stats} barMax={barMax} />
              {share}
            </div>
          </>
        ) : (
          <div className="flex min-h-8 items-center gap-x-2">
            <Text size="small" className="text-ui-fg-muted">
              {t("customerSources.card.noCustomers")}
            </Text>
            {share}
          </div>
        )}
      </div>
    </div>
  );
};
