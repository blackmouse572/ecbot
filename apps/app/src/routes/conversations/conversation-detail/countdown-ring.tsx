import { clx } from "@medusajs/ui";
import type { FC, ReactNode } from "react";

interface Props {
  /** Milliseconds left, and the whole span they count down from. */
  left: number;
  total: number;
  /** Turn orange from here on. */
  warnBelow: number;
  children: ReactNode;
}

const R = 17;
const LENGTH = 2 * Math.PI * R;

/** A ring around a button that empties as the time runs out. */
export const CountdownRing: FC<Props> = ({
  left,
  total,
  warnBelow,
  children,
}) => (
  <span className="relative inline-flex p-1 [&>button]:rounded-full">
    <svg
      aria-hidden
      viewBox="0 0 36 36"
      className="pointer-events-none absolute inset-0 size-full -rotate-90"
    >
      <circle
        cx="18"
        cy="18"
        r={R}
        fill="none"
        strokeWidth="2"
        className="stroke-ui-border-base"
      />
      <circle
        cx="18"
        cy="18"
        r={R}
        fill="none"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={LENGTH}
        strokeDashoffset={LENGTH * (1 - Math.min(1, left / total))}
        className={clx(
          "transition-[stroke-dashoffset] duration-1000 ease-linear",
          left <= warnBelow
            ? "stroke-ui-tag-orange-icon"
            : "stroke-ui-fg-interactive",
        )}
      />
    </svg>
    {children}
  </span>
);
