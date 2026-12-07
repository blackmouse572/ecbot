import { languages } from "@/i18n/languages";
import { parseCellDate } from "@repo/ui/utils";
import { format, formatDistanceToNow } from "date-fns";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
type DateValue = Date | string | number | null | undefined;
type DateOptions = { date: DateValue; includeTime?: boolean };

const isDateOptions = (date: DateValue | DateOptions): date is DateOptions =>
  !!date && typeof date === "object" && !(date instanceof Date);

export function useDate() {
  const { i18n } = useTranslation();
  const getFullDate = useCallback(
    (date: DateValue | DateOptions) => {
      const locale = languages.find(
        (lang) => lang.code === i18n.language,
      )?.date_locale;
      const { date: value, includeTime = false } = isDateOptions(date)
        ? date
        : { date };
      const actualDate = parseCellDate(value);

      // An unset or invalid date (null, the epoch) reads as a dash, like
      // DateCell, never as "1 thg 1, 1970".
      if (!actualDate) {
        return "-";
      }

      // Format based on locale and options
      if (!locale) {
        return includeTime
          ? actualDate.toLocaleString(i18n.language)
          : actualDate.toLocaleDateString(i18n.language);
      }

      return format(actualDate, includeTime ? "PPpp" : "PP", { locale });
    },
    [i18n.language],
  );

  const getRelativeDate = useCallback(
    (date: Date) => {
      const locale = languages.find(
        (lang) => lang.code === i18n.language,
      )?.date_locale;
      return formatDistanceToNow(date, { locale });
    },
    [i18n.language],
  );

  const getRelativeDateOrFullDate = useCallback(
    (
      date: Date,
      options?: {
        maxTime?: number;
        includeTime?: boolean;
      },
    ) => {
      const { maxTime = 24 * 60 * 60 * 1000, includeTime = false } =
        options || {};
      const locale = languages.find(
        (lang) => lang.code === i18n.language,
      )?.date_locale;
      const now = new Date();
      const diff = now.getTime() - date.getTime();
      if (diff > maxTime) {
        return format(date, includeTime ? "PPpp" : "PP", { locale });
      }
      return formatDistanceToNow(date, { locale, includeSeconds: includeTime });
    },
    [i18n.language],
  );

  return {
    getFullDate,
    getRelativeDate,
    getRelativeDateOrFullDate,
  };
}
