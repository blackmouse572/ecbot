import { clx } from "@medusajs/ui";
import { useEffect, useRef, type FC } from "react";

/** 8x8 Bayer thresholds, 0 to 63. */
const BAYER = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
  14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
  61, 29, 53, 21,
];

/** Cell size in CSS px, and how long one sweep takes. */
const CELL = 3;
const PERIOD_S = 3.8;
const CORE = "rgba(124, 58, 237, 0.6)";
const EDGE = "rgba(59, 130, 246, 0.42)";

type Props = { className?: string };

/**
 * A violet-to-blue Bayer dither band that sweeps diagonally across its
 * positioned parent, the "AI is writing this" effect. Under reduced motion it
 * stays as one still frame. Decoration only, hidden from screen readers.
 */
export const DitherWave: FC<Props> = ({ className }) => {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) return;
    const still = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = node.getBoundingClientRect();
    node.width = width * ratio;
    node.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const cols = Math.ceil(width / CELL);
    const rows = Math.ceil(height / CELL);
    const span = width * 0.8 + height * 0.6;
    const started = performance.now();
    let frame = 0;

    const draw = (now: number) => {
      const t = still ? 0.9 : (now - started) / 1000;
      const sweep = ((t / PERIOD_S) * 1.6) % 1.6;
      context.clearRect(0, 0, width, height);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const px = x * CELL;
          const py = y * CELL;
          const d = (px * 0.8 + py * 0.6) / span;
          const band = (((d * 1.6 - sweep) % 1.6) + 1.6) % 1.6;
          const core = Math.exp(-(((band - 0.4) / 0.24) ** 2));
          const ripple = 0.5 + 0.5 * Math.sin(px / 36 + py / 50 - t * 2.4);
          const level = core * (0.8 + 0.25 * ripple) + 0.07 * ripple;
          if (level * 64 > (BAYER[(y % 8) * 8 + (x % 8)] ?? 64)) {
            context.fillStyle = core > 0.6 ? CORE : EDGE;
            context.fillRect(px, py, CELL - 1, CELL - 1);
          }
        }
      }
      if (!still) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className={clx(
        "pointer-events-none absolute inset-0 size-full",
        className,
      )}
    />
  );
};
