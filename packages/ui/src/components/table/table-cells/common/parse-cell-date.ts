/**
 * Parse a cell's date prop, returning `undefined` for anything unusable.
 *
 * `new Date("nonsense")` yields an Invalid Date, which is **truthy** — so a
 * plain falsy check lets it through and date-fns then throws `RangeError:
 * Invalid time value` out of render, taking down the whole table for one bad
 * row. These cells are fed arbitrary API fields, so they validate rather than
 * trust.
 *
 * The epoch (time 0) also counts as no date: it is what an unset timestamp
 * becomes on the way to the client.
 */
export function parseCellDate(
  value: Date | string | number | null | undefined,
): Date | undefined {
  if (!value) {
    return undefined;
  }

  const date = value instanceof Date ? value : new Date(value);

  const time = date.getTime();

  // The epoch is an unset timestamp, not a real date: showing it reads as
  // "1 thg 1 năm 1970".
  return Number.isNaN(time) || time === 0 ? undefined : date;
}
