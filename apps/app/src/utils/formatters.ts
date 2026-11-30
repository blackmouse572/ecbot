export const formatCurrency = (
  amount: number | undefined,
  currency: string | undefined,
) => {
  if (!amount || !currency) {
    return "-";
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency || "USD",
  }).format(amount);
};

const RELATIVE_TIME_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "5 minutes ago" / "5 phút trước", in the given UI language. */
export const formatRelativeTime = (
  dateString: string,
  locale: string,
  now = Date.now(),
) => {
  const seconds = (new Date(dateString).getTime() - now) / 1000;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of RELATIVE_TIME_UNITS) {
    if (Math.abs(seconds) >= size) {
      return rtf.format(Math.round(seconds / size), unit);
    }
  }
  return rtf.format(0, "second");
};

/** "in 29 minutes" while under a day away; past that the clock time says it. */
export const formatCountdown = (
  dateString: string,
  locale: string,
  now = Date.now(),
) =>
  new Date(dateString).getTime() - now < 86_400_000
    ? formatRelativeTime(dateString, locale, now)
    : undefined;

const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** "Hôm nay, 19:06" / "Thứ Tư, 2/12, 09:00": a clock time and its day. */
export const formatDayTime = (
  dateString: string,
  locale: string,
  now = Date.now(),
) => {
  const date = new Date(dateString);
  const days = Math.round(
    (startOfDay(date.getTime()) - startOfDay(now)) / 86_400_000,
  );
  const day =
    days === 0 || days === 1
      ? new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
          days,
          "day",
        )
      : new Intl.DateTimeFormat(locale, {
          weekday: "long",
          day: "numeric",
          month: "numeric",
        }).format(date);
  const time = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);

  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${time}`;
};
