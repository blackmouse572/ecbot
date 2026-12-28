import type { NotificationItem } from "@/hooks/api/notifications";
import { TOKEN_CREDITED_KIND } from "./constants";

/** A token top-up that came with a note from our team: it gets the dialog. */
export const isTokenCreditNote = (notification: NotificationItem) => {
  const data = notification.metadata?.data;
  return (
    data?.kind === TOKEN_CREDITED_KIND &&
    typeof data.amount === "number" &&
    typeof data.note === "string" &&
    data.note.trim().length > 0
  );
};
