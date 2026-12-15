import { addMonths, addWeeks } from "date-fns";
import { useSearchParams } from "react-router-dom";
import type { PostView } from "../../types";

const VIEWS: PostView[] = ["week", "month", "list"];

/** "yyyy-MM-dd" from the URL as a local day; anything else is today. */
const readDay = (value: string | null) => {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return new Date();
  const day = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  return Number.isNaN(day.getTime()) ? new Date() : day;
};

const pad = (value: number) => String(value).padStart(2, "0");
const writeDay = (day: Date) =>
  `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;

/**
 * Tuần, Tháng or Danh sách and the day on screen live in the URL (?view=,
 * ?date=), so a link or Back lands on the same week.
 */
export const useCalendarParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const raw = searchParams.get("view") as PostView | null;
  const view: PostView = raw && VIEWS.includes(raw) ? raw : "week";
  const date = readDay(searchParams.get("date"));

  const setParam = (key: string, value: string | null) =>
    setSearchParams((params) => {
      if (value === null) params.delete(key);
      else params.set(key, value);
      return params;
    });

  return {
    view,
    date,
    /**
     * Link state that brings Sửa and Soạn bài back to the same week or
     * month: the route modal reads restore_params when it closes.
     */
    restore: { restore_params: searchParams.toString() },
    setView: (next: PostView) =>
      setParam("view", next === "week" ? null : next),
    /** ‹ › step one week or month; Hôm nay clears the date. */
    step: (direction: 1 | -1) =>
      setParam(
        "date",
        writeDay(
          view === "month"
            ? addMonths(date, direction)
            : addWeeks(date, direction),
        ),
      ),
    today: () => setParam("date", null),
  };
};
