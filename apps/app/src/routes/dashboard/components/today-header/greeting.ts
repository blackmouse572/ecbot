/** The greeting for the hour of day: sáng to 11:00, trưa to 13:00, chiều to
 * 18:00, then tối. */
export const greetingKey = (hour: number) =>
  hour < 11
    ? "morning"
    : hour < 13
      ? "noon"
      : hour < 18
        ? "afternoon"
        : "evening";
