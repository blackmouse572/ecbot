/**
 * The 2px dot each of the 16 levels adds to an 8px tile, in Bayer order: level
 * k draws its dot inside a smaller ellipse than level k-1, so the tile fills up
 * towards the centre and only the first dot survives at the edge.
 */
export const DITHER_LEVELS: readonly (readonly [number, number])[] = [
  [0, 0],
  [4, 4],
  [4, 0],
  [0, 4],
  [2, 2],
  [6, 6],
  [6, 2],
  [2, 6],
  [2, 0],
  [6, 4],
  [6, 0],
  [2, 4],
  [0, 2],
  [4, 6],
  [4, 2],
  [0, 6],
];

/** Each level's ellipse is this much smaller than the one before it. */
export const DITHER_STEP = 0.857;
