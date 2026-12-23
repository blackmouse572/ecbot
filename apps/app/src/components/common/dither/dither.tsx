import { clx } from "@medusajs/ui";
import { Fragment, useId, type FC } from "react";
import { DITHER_LEVELS, DITHER_STEP } from "./dither-levels";

export type DitherTone = "blue" | "green" | "purple" | "orange" | "red";

const TONE: Record<DitherTone, string> = {
  blue: "text-ui-fg-interactive",
  green: "text-ui-tag-green-icon",
  // The design's violet-500: tag-purple-icon is too pale at this opacity.
  purple: "text-[#8b5cf6]",
  orange: "text-ui-tag-orange-icon",
  red: "text-ui-tag-red-icon",
};

type Props = {
  tone: DitherTone;
  /** Centre of the dither, where it is solid, in the card's box: "100%", "62%", "159px". */
  cx?: string;
  cy?: string;
  /** How far the dots reach from the centre, in px. */
  rx: number;
  ry: number;
  className?: string;
};

/**
 * Static 2px Bayer dither in a state colour, the mark for a card that needs
 * the owner's eye. It covers its positioned parent and follows its rounded
 * corners. The card it marks needs `isolate`: the dots then paint above the
 * card's background and under its content. Keep the centre in empty space, never under text.
 * Decoration only, hidden from screen readers.
 */
export const Dither: FC<Props> = ({
  tone,
  cx = "100%",
  cy = "0",
  rx,
  ry,
  className,
}) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <div
      aria-hidden
      className={clx(
        "pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]",
        TONE[tone],
        className,
      )}
    >
      <svg className="size-full">
        <defs>
          {DITHER_LEVELS.map(([x, y], k) => (
            <Fragment key={k}>
              <pattern
                id={`${id}p${k}`}
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
              >
                <rect x={x} y={y} width="2" height="2" fill="currentColor" />
              </pattern>
              <clipPath id={`${id}c${k}`}>
                <ellipse
                  cx={cx}
                  cy={cy}
                  rx={Math.round(rx * DITHER_STEP ** k)}
                  ry={Math.round(ry * DITHER_STEP ** k)}
                />
              </clipPath>
            </Fragment>
          ))}
        </defs>
        <g opacity="0.24">
          {DITHER_LEVELS.map((_, k) => (
            <rect
              key={k}
              width="100%"
              height="100%"
              fill={`url(#${id}p${k})`}
              clipPath={`url(#${id}c${k})`}
            />
          ))}
        </g>
      </svg>
    </div>
  );
};
