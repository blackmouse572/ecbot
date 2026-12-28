import { DropdownMenu, Text, clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { tokenCreditText } from "@/components/token-credit";
import type { NotificationItem } from "@/hooks/api/notifications";
import { formatRelativeTime } from "@/utils/formatters";

import { NotificationIcon } from "./notification-icon";

type NotificationRowProps = {
  notification: NotificationItem;
  // Unread, or unread when the menu opened (highlighted until it closes).
  isNew: boolean;
  onClick?: () => void;
  // Menu items under the row (Accept and Decline on an invitation). They sit
  // beside the row's own item, never inside it, so each stays one menuitem.
  actions?: ReactNode;
  /** Opens something in place (a dialog) instead of following actionUrl. */
  opensInPlace?: boolean;
};

export const NotificationRow: FC<NotificationRowProps> = ({
  notification,
  isNew,
  onClick,
  actions,
  opensInPlace = false,
}) => {
  const { t, i18n } = useTranslation();
  const text = tokenCreditText(notification, t, i18n.language) ?? notification;
  const actionUrl = opensInPlace ? undefined : notification.metadata?.actionUrl;

  const content = (
    <div
      className={clx("flex w-full items-start gap-x-3 px-2 py-2", {
        "bg-ui-bg-highlight": isNew,
      })}
    >
      <NotificationIcon notification={notification} />
      <div className="flex min-w-0 flex-1 flex-col gap-y-0.5">
        <div className="flex items-start gap-x-2">
          <Text
            size="small"
            weight="plus"
            leading="compact"
            className="flex-1 truncate"
          >
            {text.title}
          </Text>
          {isNew && (
            <span className="bg-ui-fg-interactive mt-1.5 size-1.5 shrink-0 rounded-full" />
          )}
        </div>
        <Text
          size="xsmall"
          leading="compact"
          className="text-ui-fg-subtle line-clamp-2"
        >
          {text.message}
        </Text>
        <Text size="xsmall" leading="compact" className="text-ui-fg-muted">
          {formatRelativeTime(notification.createdAt, i18n.language)}
        </Text>
      </div>
    </div>
  );

  const row = actionUrl ? (
    <DropdownMenu.Item asChild className="p-0" onClick={onClick}>
      <Link to={actionUrl}>{content}</Link>
    </DropdownMenu.Item>
  ) : (
    <DropdownMenu.Item className="p-0" onClick={onClick}>
      {content}
    </DropdownMenu.Item>
  );

  if (!actions) return row;

  return (
    <div className={clx({ "bg-ui-bg-highlight": isNew })}>
      {row}
      {/* pl-12 lines the buttons up with the text (px-2 + icon + gap). */}
      <div className="flex gap-x-1 pb-2 pl-12">{actions}</div>
    </div>
  );
};
