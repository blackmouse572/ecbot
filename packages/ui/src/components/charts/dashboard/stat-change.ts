/** A count below this last period swings too much for its change to mean anything. */
const MIN_PREVIOUS_COUNT = 5;

/**
 * The change worth showing against last period, or null. A rate changes in
 * percentage points rounded to one decimal and shows at any previous value; a
 * count changes by its difference and hides when last period had under 5.
 */
export const statChange = (
  current: number | null | undefined,
  previous: number | null | undefined,
  rate = false,
): number | null => {
  if (current == null || previous == null) return null;
  if (!rate && previous < MIN_PREVIOUS_COUNT) return null;
  const scale = rate ? 10 : 1;
  return Math.round((current - previous) * scale) / scale;
};
