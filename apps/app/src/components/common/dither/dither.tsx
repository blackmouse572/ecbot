import { clx } from "@medusajs/ui";
import { useMemo, type FC } from "react";
import { ditherDots, type DitherOrigin } from "./dither-dots";

export type DitherTone = "blue" | "green" | "purple" | "orange" | "red";

const TONE: Record<DitherTone, string> = {
  blue: "text-ui-tag-blue-icon",
  green: "text-ui-tag-green-icon",
  purple: "text-ui-tag-purple-icon",
  orange: "text-ui-tag-orange-icon",
  red: "text-ui-tag-red-icon",
};

const PLACE: Record<DitherOrigin, string> = {
  "top-right": "top-0",
  right: "top-1/2 -translate-y-1/2",
  "bottom-right": "bottom-0",
};

type Props = {
  tone: DitherTone;
  origin?: DitherOrigin;
  width?: number;
  height?: number;
  /** Position it in the card's empty space: it must never sit under text. */
  className?: string;
};

/**
 * Static 2px Bayer dither in a state colour, fading out from one corner: the
 * mark for a card that needs the owner's eye. Decoration only, so it is
 * hidden from screen readers and lets clicks through.
 */
export const Dither: FC<Props> = ({
  tone,
  origin = "top-right",
  width = 240,
  height = 96,
  className,
}) => {
  const path = useMemo(
    () =>
      ditherDots({ width, height, origin })
        .map(([x, y]) => `M${x} ${y}h2v2h-2z`)
        .join(""),
    [width, height, origin],
  );

  return (
    <svg
      aria-hidden
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={clx(
        "pointer-events-none absolute right-0 opacity-25",
        PLACE[origin],
        TONE[tone],
        className,
      )}
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
};
