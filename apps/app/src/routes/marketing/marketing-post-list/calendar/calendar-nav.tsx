import { useDate } from "@/hooks/use-date";
import { Button, IconButton } from "@medusajs/ui";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { isSameMonth, isSameYear } from "date-fns";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import type { CalendarView } from "../../types";

type Props = {
  view: CalendarView;
  /** The days on screen, first to last. */
  days: Date[];
  /** Any day of the month on screen. */
  date: Date;
  onStep: (direction: 1 | -1) => void;
  onToday: () => void;
};

/** Hôm nay, ‹ ›, and which week or month is on screen. */
export const CalendarNav: FC<Props> = ({
  view,
  days,
  date,
  onStep,
  onToday,
}) => {
  const { t } = useTranslation();
  const { formatDate } = useDate();
  const first = days[0];
  const last = days[days.length - 1];

  const label =
    view === "month"
      ? formatDate(date, "LLLL, yyyy")
      : isSameMonth(first, last)
        ? `${formatDate(first, "d")} – ${formatDate(last, "d MMM, yyyy")}`
        : `${formatDate(first, isSameYear(first, last) ? "d MMM" : "d MMM, yyyy")} – ${formatDate(last, "d MMM, yyyy")}`;

  return (
    <div className="flex items-center gap-x-2">
      <Button size="small" variant="secondary" onClick={onToday}>
        {t("marketing.posts.calendar.today")}
      </Button>
      <div className="flex items-center">
        <IconButton
          size="small"
          variant="transparent"
          aria-label={t(`marketing.posts.calendar.previous.${view}`)}
          onClick={() => onStep(-1)}
        >
          <IconChevronLeft className="size-4" />
        </IconButton>
        <IconButton
          size="small"
          variant="transparent"
          aria-label={t(`marketing.posts.calendar.next.${view}`)}
          onClick={() => onStep(1)}
        >
          <IconChevronRight className="size-4" />
        </IconButton>
      </div>
      <span className="txt-compact-medium-plus text-ui-fg-base first-letter:uppercase tabular-nums">
        {label}
      </span>
    </div>
  );
};
