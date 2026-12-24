import { languages } from "@/i18n/languages";
import { parseCellDate } from "@repo/ui/utils";
import {
  differenceInCalendarDays,
  format,
  formatDistanceToNow,
} from "date-fns";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
type DateValue = Date | string | number | null | undefined;
type DateOptions = { date: DateValue; includeTime?: boolean };

const isDateOptions = (date: DateValue | DateOptions): date is DateOptions =>
  !!date && typeof date === "object" && !(date instanceof Date);

export function useDate() {
  const { i18n, t } = useTranslation();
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

      return format(actualDate, includeTime ? "PPp" : "PP", { locale });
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
        return format(date, includeTime ? "PPp" : "PP", { locale });
      }
      return formatDistanceToNow(date, { locale, includeSeconds: includeTime });
    },
    [i18n.language],
  );

  /**
   * A list's "when", short: the time today, "Hôm qua 21:18" or "Mai 09:00",
   * the weekday within a week either way, then the day and month (and the
   * year when it is not this one). Inside a sentence ("Gửi lỗi từ …") the
   * day word follows the time: "20:30 hôm qua", "20:30 thứ 3".
   */
  const getShortDate = useCallback(
    (date: DateValue, { inSentence = false } = {}) => {
      const actualDate = parseCellDate(date);
      if (!actualDate) return "-";

      const locale = languages.find(
        (lang) => lang.code === i18n.language,
      )?.date_locale;
      const time = format(actualDate, "HH:mm", { locale });
      const now = new Date();
      const days = differenceInCalendarDays(now, actualDate);

      if (days === 0) return time;
      if (days === 1)
        return t(
          inSentence ? "general.yesterdayAtInline" : "general.yesterdayAt",
          { time },
        );
      if (days === -1)
        return t(
          inSentence ? "general.tomorrowAtInline" : "general.tomorrowAt",
          { time },
        );
      if (Math.abs(days) < 7) {
        const day = format(actualDate, "EEE", { locale });
        if (!inSentence) return `${day} ${time}`;
        // Mid-sentence Vietnamese writes the weekday lower case: "từ 20:30 thứ 3".
        return `${time} ${i18n.language === "vi" ? day.toLowerCase() : day}`;
      }

      return format(
        actualDate,
        actualDate.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy",
        { locale },
      );
    },
    [i18n.language, t],
  );

  /**
   * A day with no time, inside a sentence ("gửi hôm qua, hết hạn 28 thg 12"):
   * hôm nay, hôm qua, ngày mai, then the day and month (and the year when it
   * is not this one).
   */
  const getDay = useCallback(
    (date: DateValue) => {
      const actualDate = parseCellDate(date);
      if (!actualDate) return "-";

      const now = new Date();
      const days = differenceInCalendarDays(now, actualDate);
      if (days === 0) return t("general.todayInline");
      if (days === 1) return t("general.yesterdayInline");
      if (days === -1) return t("general.tomorrowInline");

      return format(
        actualDate,
        actualDate.getFullYear() === now.getFullYear() ? "d MMM" : "d MMM yyyy",
        {
          locale: languages.find((lang) => lang.code === i18n.language)
            ?.date_locale,
        },
      );
    },
    [i18n.language, t],
  );

  /** A date in a date-fns pattern ("EEE d/M", "HH:mm") in the app language. */
  const formatDate = useCallback(
    (date: Date, pattern: string) =>
      format(date, pattern, {
        locale: languages.find((lang) => lang.code === i18n.language)
          ?.date_locale,
      }),
    [i18n.language],
  );

  return {
    formatDate,
    getDay,
    getFullDate,
    getShortDate,
    getRelativeDate,
    getRelativeDateOrFullDate,
  };
}
