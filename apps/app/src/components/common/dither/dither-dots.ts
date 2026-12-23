/** Where the dither is densest: a corner, or the middle of the right edge. */
export type DitherOrigin = "top-right" | "right" | "bottom-right";

/** Each dot is 2px; a 4x4 Bayer matrix of them makes the 8px tile. */
const DOT = 2;
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
/** Even at its origin the dither leaves gaps, so it reads as pixels. */
const MAX_DENSITY = 0.6;

const ORIGIN: Record<
  DitherOrigin,
  (w: number, h: number) => [number, number, number, number]
> = {
  // [x, y, x radius, y radius] of the falloff ellipse.
  "top-right": (w, h) => [w, 0, w, h],
  right: (w, h) => [w, h / 2, w, h / 2],
  "bottom-right": (w, h) => [w, h, w, h],
};

/**
 * The top-left corner of every dot in a `width` x `height` box: ordered
 * dithering of a falloff that is densest at `origin` and gone at the far edge.
 */
export const ditherDots = ({
  width,
  height,
  origin,
}: {
  width: number;
  height: number;
  origin: DitherOrigin;
}): [number, number][] => {
  const [ox, oy, rx, ry] = ORIGIN[origin](width, height);
  const dots: [number, number][] = [];
  for (let y = 0; y < height; y += DOT) {
    for (let x = 0; x < width; x += DOT) {
      const dx = (x + DOT / 2 - ox) / rx;
      const dy = (y + DOT / 2 - oy) / ry;
      const level = (1 - Math.sqrt(dx * dx + dy * dy)) * MAX_DENSITY;
      const threshold = (BAYER[(y / DOT) % 4][(x / DOT) % 4] + 0.5) / 16;
      if (level > threshold) dots.push([x, y]);
    }
  }
  return dots;
};
