import { Dither } from "@/components/common/dither/dither";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ExclamationCircle } from "@medusajs/icons";
import { Text, clx } from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

type Account = Pick<
  AccountGetDetailResponseDto,
  "id" | "type" | "name" | "status" | "repliesPaused" | "sendFailingSince"
>;

type Props = { accounts: Account[] };

/** More than this and the card counts the rest instead of listing them. */
const SHOWN = 3;

/**
 * The channels an agent answers on, each by name with what is wrong with it,
 * so a failing channel shows on the agent list without opening anything.
 */
export const ChatbotCardChannels: FC<Props> = ({ accounts }) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();

  if (accounts.length === 0) {
    return (
      <Link
        to={`/${workspaceSlug}/${ROUTES.Accounts}`}
        className="txt-compact-small-plus text-ui-fg-interactive hover:text-ui-fg-interactive-hover relative z-10 self-start"
      >
        {t("chatbot.list.columns.connectChannel")}
      </Link>
    );
  }

  const rest = accounts.length - SHOWN;
  // A failing channel goes first, so "+ N more" never hides it.
  const shown = [
    ...accounts.filter(isFailing),
    ...accounts.filter((account) => !isFailing(account)),
  ].slice(0, SHOWN);

  return (
    <div className="flex flex-col gap-y-2">
      <Text size="small" className="text-ui-fg-subtle">
        {t("chatbot.details.general.summary", { count: accounts.length })}
      </Text>
      <ul className="flex flex-col gap-y-2">
        {shown.map((account) => (
          <li
            key={account.id}
            className={clx(
              "flex min-w-0 items-start gap-x-2",
              // Positioned for the dither, so it lets clicks through to
              // the card's link; the channel link takes its own.
              isFailing(account) && "pointer-events-none relative",
            )}
          >
            {/* Centred on the failing channel, from the card's right edge. */}
            {isFailing(account) && (
              <Dither
                tone="orange"
                cy="50%"
                rx={80}
                ry={48}
                className="-inset-y-12 -right-4"
              />
            )}
            <PlatformIcon size={20} type={account.type} />
            {/* A hint that doesn't fit beside the name goes under it, so the
                name is never cut for it. */}
            <div className="flex min-h-5 min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <Link
                to={`/${workspaceSlug}/${ROUTES.Accounts}/${account.id}`}
                className="txt-compact-small text-ui-fg-base hover:text-ui-fg-interactive pointer-events-auto relative z-10 max-w-full truncate"
              >
                {account.name}
              </Link>
              <ChannelHint account={account} />
            </div>
          </li>
        ))}
        {rest > 0 && (
          <li>
            <Text size="small" className="text-ui-fg-subtle">
              {t("chatbot.list.card.moreChannels", { count: rest })}
            </Text>
          </li>
        )}
      </ul>
    </div>
  );
};

const isFailing = (account: Account) =>
  account.status === "ACTIVE" && !!account.sendFailingSince;

/** Nothing for a channel that works; otherwise the state, as the Kênh list says it. */
const ChannelHint: FC<{ account: Account }> = ({ account }) => {
  const { t } = useTranslation();
  const { getShortDate } = useDate();

  if (isFailing(account)) {
    return (
      <span className="txt-compact-small text-ui-tag-orange-text flex shrink-0 items-center gap-x-1">
        <ExclamationCircle className="text-ui-tag-orange-icon" />
        {t("accounts.details.statuses.failing.since", {
          time: getShortDate(account.sendFailingSince),
        })}
      </span>
    );
  }

  const label =
    account.status === "BLOCKED"
      ? t("accounts.details.statuses.blocked.label")
      : account.status === "INACTIVE"
        ? t("accounts.details.statuses.inactive.label")
        : account.repliesPaused
          ? t("accounts.details.statuses.paused.label")
          : null;

  if (!label) return null;

  return (
    <span
      className={clx(
        "txt-compact-small shrink-0",
        account.status === "BLOCKED" ? "text-ui-fg-error" : "text-ui-fg-muted",
      )}
    >
      {label}
    </span>
  );
};
