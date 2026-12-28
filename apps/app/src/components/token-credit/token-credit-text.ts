import type { TFunction } from "i18next";
import type { NotificationItem } from "@/hooks/api/notifications";
import { TOKEN_CREDITED_KIND } from "./constants";

/**
 * Bell and toast text for a token top-up, in the reader's language. The API
 * writes the stored text once, in its default language, so its amount can't
 * be grouped for the reader; this one reads the raw amount instead.
 */
export const tokenCreditText = (
  notification: NotificationItem,
  t: TFunction,
  language: string,
): { title: string; message: string } | null => {
  const data = notification.metadata?.data;
  if (data?.kind !== TOKEN_CREDITED_KIND || typeof data.amount !== "number") {
    return null;
  }
  const added = t("tokenCredit.rowMessage", {
    amount: data.amount.toLocaleString(language),
  });
  const hasNote = typeof data.note === "string" && data.note.trim() !== "";
  return {
    title: t("tokenCredit.title"),
    message: hasNote ? `${added} ${t("tokenCredit.rowNote")}` : added,
  };
};
