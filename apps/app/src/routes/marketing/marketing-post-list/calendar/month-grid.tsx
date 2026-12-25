import type { MarketingPostGetResponseDto } from "@/hooks/api/marketing-posts";
import { useDate } from "@/hooks/use-date";
import type { FC } from "react";
import { MonthDay } from "./month-day";
import { dayKey } from "./utils";

type Props = {
  days: Date[];
  month: Date;
  byDay: Map<string, MarketingPostGetResponseDto[]>;
  /** Dịp sắp tới names by day (yyyy-MM-dd). */
  occasions: Map<string, string>;
  now: Date;
  enter: Map<string, number> | null;
  settledId: string | null;
  onCompose: (at: Date) => void;
};

/** Tháng: the whole weeks around the month, seven days a row. */
export const MonthGrid: FC<Props> = ({ days, byDay, ...rest }) => {
  const { formatDate } = useDate();

  return (
    <div className="grid grid-cols-7 [&>*:nth-child(7n)]:border-r-0">
      {days.slice(0, 7).map((day) => (
        <span
          key={`head-${dayKey(day)}`}
          className="txt-compact-xsmall text-ui-fg-subtle border-ui-border-base border-r border-b px-2 py-2 capitalize"
        >
          {formatDate(day, "EEE")}
        </span>
      ))}
      {days.map((day) => (
        <MonthDay
          key={dayKey(day)}
          day={day}
          posts={byDay.get(dayKey(day)) ?? []}
          {...rest}
        />
      ))}
    </div>
  );
};
