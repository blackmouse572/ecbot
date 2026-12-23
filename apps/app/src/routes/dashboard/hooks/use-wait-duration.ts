import { useCallback } from "react";
import { useTranslation } from "react-i18next";

const MINUTE = 60_000;

/** How long ago `since` was, in words a shop owner reads at a glance:
 * "32 phút", "2 giờ 10 phút", "3 ngày". */
export const useWaitDuration = () => {
  const { t } = useTranslation();

  return useCallback(
    (since: string | null | undefined) => {
      if (!since) return undefined;
      const minutes = Math.max(
        1,
        Math.floor((Date.now() - new Date(since).getTime()) / MINUTE),
      );
      if (minutes < 60)
        return t("dashboard.today.duration.minutes", { count: minutes });
      const hours = Math.floor(minutes / 60);
      if (hours < 24) {
        const rest = minutes % 60;
        return rest
          ? t("dashboard.today.duration.hoursMinutes", {
              hours,
              minutes: rest,
            })
          : t("dashboard.today.duration.hours", { count: hours });
      }
      return t("dashboard.today.duration.days", {
        count: Math.floor(hours / 24),
      });
    },
    [t],
  );
};
