import { useState } from "react";
import {
  useMarkNotificationAsRead,
  useUnreadNotifications,
} from "@/hooks/api/notifications";
import { isTokenCreditNote } from "./is-token-credit-note";

/**
 * The oldest unread top-up that came with a note, to show once in a dialog.
 * Closing it marks the notification read, so it stays only in the bell, on
 * every device.
 */
export function usePendingTokenCredit() {
  const { notifications } = useUnreadNotifications();
  const markAsRead = useMarkNotificationAsRead();
  const [closed, setClosed] = useState<Set<string>>(() => new Set());

  const credit = notifications
    .filter((notification) => !closed.has(notification.id))
    .filter(isTokenCreditNote)
    .at(-1);

  const close = () => {
    if (!credit) return;
    setClosed((previous) => new Set(previous).add(credit.id));
    markAsRead.mutate(credit.id);
  };

  return { credit, close };
}
