import { useState } from "react";
import {
  useMarkNotificationAsRead,
  useUnreadNotifications,
} from "@/hooks/api/notifications";
import { UNREAD_SCAN_SIZE } from "./constants";
import { isTokenCreditNote } from "./is-token-credit-note";

/**
 * The oldest unread top-up that came with a note, to show once in a dialog.
 * Closing it marks the notification read, so it stays only in the bell, on
 * every device.
 */
export function usePendingTokenCredit() {
  // Handoffs and invitations stay unread until acted on, so a top-up can sit
  // past the default first page of 20: ask for the largest page the API allows.
  const { notifications } = useUnreadNotifications({
    perPage: UNREAD_SCAN_SIZE,
  });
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
