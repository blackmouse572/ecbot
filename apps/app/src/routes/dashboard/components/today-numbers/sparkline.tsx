import { clx } from "@medusajs/ui";
import type { FC } from "react";

const W = 100;
const H = 32;
/** Room for the stroke at the top and bottom edges. */
const PAD = 2;

/** A small line of the last days' values that sweeps in once. Its shape
 * only: the number above it carries the value. A week of zeros draws
 * nothing, since a flat line says nothing. */
export const Sparkline: FC<{ values: number[]; className?: string }> = ({
  values,
  className,
}) => {
  if (values.length < 2 || values.every((value) => value === 0)) return null;
  const max = Math.max(...values, 1);
  const d = values
    .map((value, i) => {
      const x = (i / (values.length - 1)) * W;
      const y = H - PAD - (value / max) * (H - PAD * 2);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join("");

  return (
    <svg
      aria-hidden
      data-sparkline
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      className={clx("animate-wipe h-8 w-full overflow-visible", className)}
    >
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};
