/** Today's value (the series' last day), yesterday's, and the last 7 days. */
export const todayStats = (series: number[]) => ({
  today: series.at(-1) ?? 0,
  yesterday: series.at(-2) ?? 0,
  week: series.slice(-7),
});
