import { canImportHistory } from "@/components/account-history-import";
import { useFailingChannelFix } from "@/components/account-connect/use-failing-channel-fix";
import { Dither } from "@/components/common/dither/dither";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { useDate } from "@/hooks/use-date";
import { Button, Checkbox, Text, clx } from "@medusajs/ui";
import type { AccountListResponseDto } from "@repo/client";
import { IconPlugConnected } from "@tabler/icons-react";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { AccountRepliesSwitch } from "@/routes/accounts/components/account-replies-switch";
import { AccountActions } from "../account-list-table/account-actions";
import { AccountImportCell } from "../account-list-table/account-import-cell";
import { AccountStatusCell } from "../account-list-table/account-status-cell";
import { AccountCardAgent } from "./account-card-agent";

type Props = {
  item: Pick<
    AccountListResponseDto,
    | "id"
    | "slug"
    | "name"
    | "type"
    | "status"
    | "link"
    | "sendFailingSince"
    | "repliesPaused"
    | "chatbot"
    | "historyImport"
  >;
  /** "Chọn nhiều" is on, so the card shows its checkbox. */
  selecting: boolean;
  selected: boolean;
  onSelectedChange: (selected: boolean) => void;
};

/**
 * One channel on the Kênh list (Doop 05a): its platform, state and the agent
 * answering on it. A failing channel says since when and offers its fix with
 * an orange dither; a channel nobody answers on offers Chọn agent with a blue
 * one. The name opens the channel page; the buttons, the Agent trả lời
 * switch and the menu work in place.
 */
export const AccountCard: FC<Props> = ({
  item,
  selecting,
  selected,
  onSelectedChange,
}) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();
  const failing = !!item.sendFailingSince && item.status === "ACTIVE";
  const fix = useFailingChannelFix(item);

  return (
    <article
      className={clx(
        "bg-ui-bg-base shadow-elevation-card-rest hover:shadow-elevation-card-hover relative isolate flex w-full flex-col rounded-lg transition-shadow",
        selected && "bg-ui-bg-highlight",
      )}
    >
      {/* A phone card is short (05d): no fix button, a flatter dither, and
          the blue one stays on wider screens. */}
      {failing ? (
        <>
          <Dither
            tone="orange"
            cy="100%"
            rx={118}
            ry={104}
            className="max-sm:hidden"
          />
          <Dither
            tone="orange"
            cy="100%"
            rx={96}
            ry={56}
            className="sm:hidden"
          />
        </>
      ) : (
        !item.chatbot && (
          <Dither
            tone="blue"
            cy="100%"
            rx={110}
            ry={72}
            className="max-sm:hidden"
          />
        )
      )}
      <div className="flex min-w-0 items-start gap-x-3 pl-4 pr-3 pt-4">
        {selecting && (
          <Checkbox
            className="relative z-10 mt-3"
            checked={selected}
            onCheckedChange={(value) => onSelectedChange(value === true)}
            aria-label={t("accounts.list.card.select", { name: item.name })}
          />
        )}
        <PlatformIcon size={40} type={item.type} />
        {/* The link covers the card; the controls sit above it. */}
        <Link
          to={item.slug}
          className="flex min-w-0 flex-1 flex-col outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:shadow-borders-focus"
        >
          <Text size="small" weight="plus" className="truncate">
            {item.name}
          </Text>
          <Text size="xsmall" className="text-ui-fg-muted truncate">
            {channelOf(item.type).label}
          </Text>
        </Link>
        <div className="relative z-10 -mt-0.5">
          <AccountActions item={item} />
        </div>
      </div>
      <div className="flex flex-1 flex-col items-start gap-y-2 pb-3.5 pl-[68px] pr-4 pt-3">
        <div className="flex items-center gap-x-2">
          <AccountStatusCell
            status={item.status}
            failing={failing}
            repliesPaused={item.repliesPaused}
          />
          {failing && (
            <Text size="xsmall" className="text-ui-fg-subtle">
              {t("accounts.list.card.since", {
                time: getShortDate(item.sendFailingSince, { inSentence: true }),
              })}
            </Text>
          )}
        </div>
        {failing && (
          <Text size="xsmall" className="text-ui-fg-subtle max-sm:hidden">
            {t("accounts.list.card.failingWhy")}
          </Text>
        )}
        {!failing && !item.chatbot && (
          <Text size="xsmall" className="text-ui-fg-subtle">
            {t("accounts.list.card.noAgent")}
          </Text>
        )}
        {item.historyImport && canImportHistory(item.type) && (
          // Above the card's stretched link, so its tooltip opens on hover.
          <div className="relative z-10">
            <AccountImportCell
              type={item.type}
              historyImport={item.historyImport}
            />
          </div>
        )}
        {failing && fix && (
          <Button
            size="small"
            variant="secondary"
            className="relative z-10 max-sm:hidden"
            asChild
          >
            <Link to={fix.to}>
              <IconPlugConnected className="size-4" />
              {fix.label}
            </Link>
          </Button>
        )}
      </div>
      {/* Like the agent cards, the on/off switch sits in the footer, here
          beside the agent it turns on or off; its label is for screen
          readers only. */}
      <footer className="border-ui-border-base flex min-h-12 items-center justify-between gap-x-3 border-t px-4 py-2">
        <AccountCardAgent accountId={item.id} chatbot={item.chatbot} />
        {item.status === "ACTIVE" && item.chatbot && (
          <div className="relative z-10 shrink-0">
            <AccountRepliesSwitch
              accountId={item.id}
              repliesPaused={item.repliesPaused}
              hideLabel
            />
          </div>
        )}
      </footer>
    </article>
  );
};
