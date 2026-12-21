import { useDate } from "@/hooks/use-date";
import { differenceInCalendarDays } from "date-fns";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";

/** "Hôm nay · Chủ nhật 20/12", "Hôm qua · ...", then "Thứ sáu 18/12". */
export const useDayLabel = () => {
  const { t } = useTranslation();
  const { formatDate } = useDate();

  return useCallback(
    (orderedAt: string) => {
      const date = new Date(orderedAt);
      const sameYear = date.getFullYear() === new Date().getFullYear();
      const day = formatDate(date, sameYear ? "EEEE d/M" : "EEEE d/M/yyyy");
      const ago = differenceInCalendarDays(new Date(), date);

      if (ago === 0) return { name: t("orders.list.today"), day };
      if (ago === 1) return { name: t("orders.list.yesterday"), day };

      return { name: day, day: null };
    },
    [formatDate, t],
  );
};
