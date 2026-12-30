import { Tooltip } from "@medusajs/ui";
import { useDate } from "../../../../../hooks/use-date";
import { parseCellDate } from "../parse-cell-date";
import { PlaceholderCell } from "../placeholder-cell";

type ShortDateCellProps = {
  date?: Date | string | null;
};

/**
 * A list's "when", short ("13:42", "Hôm qua 21:18", "28 thg 11"), with the
 * full date and time on hover.
 */
export const ShortDateCell = ({ date: _date }: ShortDateCellProps) => {
  const { getShortDate, getFullDate } = useDate();
  const date = parseCellDate(_date);

  if (!date) {
    return <PlaceholderCell />;
  }

  return (
    <div className="flex h-full w-full items-center overflow-hidden">
      <Tooltip
        className="z-10"
        content={
          <span className="text-pretty">
            {getFullDate({ date, includeTime: true })}
          </span>
        }
      >
        <span className="truncate tabular-nums">{getShortDate(date)}</span>
      </Tooltip>
    </div>
  );
};
