import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useUpdateRepliesPaused } from "@/hooks/api/accounts";
import { useDate } from "@/hooks/use-date";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { useUISound } from "@/modules/sound";
import { AccountActions } from "@/routes/accounts/accounts-list/components/account-list-table";
import { AccountStatusCell } from "@/routes/accounts/accounts-list/components/account-list-table/account-status-cell";
import { ROUTES } from "@/routes/constants";
import { Button, Container, Heading, Label, Switch, Text } from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";

type AccountGeneralSectionProps = {
  item: AccountGetDetailResponseDto;
};

/**
 * The channel's header: logo, name, where it lives and since when, its
 * state, the Agent replies switch and a way into its conversations. On a
 * phone the switch and the state take a second row, and the conversations
 * move into ⋯.
 */
export const AccountGeneralSection = ({ item }: AccountGeneralSectionProps) => {
  const navigate = useNavigate();
  const { workspaceSlug } = useWorkspaceParams();
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const isPhone = useMediaQuery(PHONE_QUERY);
  const setPaused = useUpdateRepliesPaused(item.id);
  const playSound = useUISound();
  const isOn = !item.repliesPaused;
  const switchId = `account-replies-${item.id}`;
  const conversationsTo = `/${workspaceSlug}/${ROUTES.Conversations}?conv_account=${item.id}`;

  const connectedAt = item.createdAt ? new Date(item.createdAt) : null;
  const where = item.link
    ? item.link.replace(/^https?:\/\//, "")
    : channelOf(item.type).label;
  const connected =
    connectedAt &&
    t("accounts.details.connectedSince", {
      date: formatDate(
        connectedAt,
        connectedAt.getFullYear() === new Date().getFullYear()
          ? "d MMM"
          : "d MMM yyyy",
      ),
    });
  const status = (
    <AccountStatusCell
      status={item.status}
      failing={!!item.sendFailingSince}
      repliesPaused={item.repliesPaused}
    />
  );

  const toggle = item.status === "ACTIVE" && (
    <div className="flex items-center gap-x-2">
      <Switch
        id={switchId}
        checked={isOn}
        disabled={setPaused.isPending}
        onCheckedChange={() =>
          setPaused.mutate(isOn, {
            onSuccess: () => !isOn && playSound("toggle-on"),
          })
        }
      />
      <Label htmlFor={switchId} size="small">
        {t("accounts.details.repliesToggle")}
      </Label>
    </div>
  );

  return (
    <Container className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 sm:px-6">
      <PlatformIcon size={36} type={item.type} aria-hidden />
      <div className="min-w-0">
        <Heading className="truncate">{item.name}</Heading>
        {/* A long page link gives way first, so the date stays readable. */}
        <Text
          size="small"
          leading="compact"
          className="text-ui-fg-muted flex whitespace-nowrap"
        >
          <span className="truncate">{where}</span>
          {connected && <span className="shrink-0">&nbsp;· {connected}</span>}
        </Text>
      </div>
      <div className="flex items-center gap-x-3 sm:gap-x-4">
        {!isPhone && status}
        {!isPhone && toggle}
        {!isPhone && (
          <Button size="small" variant="secondary" asChild>
            <Link to={conversationsTo}>
              {t("accounts.details.viewConversations")}
            </Link>
          </Button>
        )}
        <AccountActions
          item={item}
          conversationsTo={isPhone ? conversationsTo : undefined}
          onUnlinked={() =>
            navigate(`/${workspaceSlug}/${ROUTES.Accounts}`, {
              replace: true,
            })
          }
        />
      </div>
      {isPhone && (
        <div className="col-span-full flex items-center justify-between gap-x-3">
          {toggle || <span />}
          {status}
        </div>
      )}
    </Container>
  );
};
