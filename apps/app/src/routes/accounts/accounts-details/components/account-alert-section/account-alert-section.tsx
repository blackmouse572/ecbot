import { channelOf } from "@/components/platform-icon/channel-catalog";
import { StatusAlertCard } from "@/components/common";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import i18n from "@/i18n";
import { ROUTES } from "@/routes/constants";
import { CheckCircleSolid, ExclamationCircle, XCircle } from "@medusajs/icons";
import { Button } from "@medusajs/ui";
import type { AccountGetDetailResponseDto } from "@repo/client";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/** The fields the card reads: a channel's status, and how its sends failed. */
type AlertItem = Pick<
  AccountGetDetailResponseDto,
  | "id"
  | "status"
  | "type"
  | "sendFailingSince"
  | "lastSendError"
  | "lastSendErrorAt"
>;

export type AccountAlertSectionProps = {
  item: AlertItem;
};

export const AccountAlertSection = ({ item }: AccountAlertSectionProps) => {
  if (item.sendFailingSince && item.status === "ACTIVE") {
    return <FailingAlert item={item} />;
  }

  const statusTerms = AccountStatusTerms[item.status];

  return (
    <StatusAlertCard
      icon={statusTerms.icon}
      title={statusTerms.title}
      description={statusTerms.description}
    />
  );
};

/**
 * What the operator can do about a failing channel depends on who owns the
 * delivery: an OAuth channel is reconnected, an API channel's replies go to the
 * operator's own callback URL, and a widget has no connection to renew at all.
 */
const FailingAlert = ({ item }: AccountAlertSectionProps) => {
  const { t } = useTranslation();
  const { workspaceSlug } = useWorkspaceParams();
  const { getFullDate } = useDate();

  const icon = <ExclamationCircle className="text-ui-tag-orange-icon" />;
  const title = t("accounts.details.statuses.failing.since", {
    time: getFullDate({
      date: new Date(item.sendFailingSince!),
      includeTime: true,
    }),
  });

  // Connecting a widget again provisions a second widget, it does not recover
  // this one, so the card only reports.
  if (item.type === "KAKAO_CHANNEL") {
    // Same for KakaoTalk: the fix is on Kakao's side (skill URL, callback),
    // and the steps for it are on this page.
    return (
      <StatusAlertCard
        icon={icon}
        title={title}
        description={t("accounts.details.statuses.failing.kakao.description")}
      />
    );
  }

  if (item.type === "WEBSITE_WIDGET") {
    return (
      <StatusAlertCard
        icon={icon}
        title={title}
        description={t(
          "accounts.details.statuses.failing.websiteWidget.description",
        )}
      />
    );
  }

  if (item.type !== "API_CHANNEL") {
    return (
      <StatusAlertCard
        icon={icon}
        title={title}
        description={t("accounts.details.statuses.failing.description")}
        action={
          <Button size="small" asChild>
            <Link
              to={`/${workspaceSlug}/${ROUTES.Accounts}/create?platform=${channelOf(item.type).connectAs}`}
            >
              {t("accounts.details.statuses.failing.action")}
            </Link>
          </Button>
        }
      />
    );
  }

  // Only a receiver that answered badly leaves an HTTP status in the recorded
  // error; a timeout or a blocked address leaves none.
  const code = item.lastSendError?.match(/status (\d{3})\b/)?.[1];

  const time = item.lastSendErrorAt
    ? getFullDate({ date: new Date(item.lastSendErrorAt), includeTime: true })
    : null;

  return (
    <StatusAlertCard
      icon={icon}
      title={title}
      description={
        code && time
          ? t("accounts.details.statuses.failing.api.description", {
              code,
              time,
            })
          : t("accounts.details.statuses.failing.api.descriptionWithoutError")
      }
      action={
        <Button size="small" asChild>
          <Link
            to={`/${workspaceSlug}/${ROUTES.Accounts}/${item.id}/callback-url/edit`}
          >
            {t("accounts.details.statuses.failing.api.action")}
          </Link>
        </Button>
      }
    />
  );
};

const AccountStatusTerms: Record<
  AccountGetDetailResponseDto["status"],
  {
    title: string;
    description?: string;
    icon?: React.ReactNode;
  }
> = {
  ACTIVE: {
    title: i18n.t("accounts.details.statuses.active.title"),
    description: i18n.t("accounts.details.statuses.active.description"),
    icon: <CheckCircleSolid className="text-ui-tag-green-icon" />,
  },
  INACTIVE: {
    title: i18n.t("accounts.details.statuses.inactive.title"),
    description: i18n.t("accounts.details.statuses.inactive.description"),
    icon: <XCircle className="text-ui-tag-gray-icon" />,
  },
  BLOCKED: {
    title: i18n.t("accounts.details.statuses.blocked.title"),
    description: i18n.t("accounts.details.statuses.blocked.description"),
    icon: <CheckCircleSolid className="text-ui-tag-red-icon" />,
  },
};
