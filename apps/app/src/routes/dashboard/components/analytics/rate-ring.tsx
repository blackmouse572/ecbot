import { clx } from "@medusajs/ui";
import type { FC } from "react";

const SIZE = 36;
const C = SIZE / 2;
const R = 15;

/** The arc from 12 o'clock, clockwise, for `percent` of a full turn. */
const arc = (percent: number) => {
  // A full turn has no end point apart from its start, so stop just short.
  const turn = (Math.min(Math.max(percent, 0), 99.99) / 100) * 2 * Math.PI;
  const x = C + R * Math.sin(turn);
  const y = C - R * Math.cos(turn);
  return `M${C} ${C - R}A${R} ${R} 0 ${turn > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
};

/** A small ring filled to a rate, drawn once when it appears. The number
 * beside it carries the value; the ring is its shape only. */
export const RateRing: FC<{ percent: number; className?: string }> = ({
  percent,
  className,
}) => (
  <svg
    aria-hidden
    data-rate-ring
    width={SIZE}
    height={SIZE}
    viewBox={`0 0 ${SIZE} ${SIZE}`}
    className={clx("shrink-0", className)}
  >
    <circle
      cx={C}
      cy={C}
      r={R}
      fill="none"
      strokeWidth={4}
      className="stroke-ui-bg-component"
    />
    {percent > 0 && (
      <path
        d={arc(percent)}
        pathLength={1}
        fill="none"
        stroke="currentColor"
        strokeWidth={4}
        strokeLinecap="round"
        className="animate-draw"
      />
    )}
  </svg>
);
