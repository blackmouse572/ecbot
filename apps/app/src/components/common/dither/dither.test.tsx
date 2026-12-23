import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Dither } from "./dither";
import { ditherDots } from "./dither-dots";

describe("ditherDots", () => {
  it("places 2px dots on the 2px grid, only inside the falloff", () => {
    const dots = ditherDots({ width: 64, height: 32, origin: "top-right" });
    expect(dots.length).toBeGreaterThan(0);
    for (const [x, y] of dots) {
      expect(x % 2).toBe(0);
      expect(y % 2).toBe(0);
      // The dot's centre is inside the ellipse around the top-right corner.
      expect(((x + 1 - 64) / 64) ** 2 + ((y + 1) / 32) ** 2).toBeLessThan(1);
    }
  });

  it("is densest at its origin and thins out away from it", () => {
    const dots = ditherDots({ width: 64, height: 64, origin: "bottom-right" });
    const near = dots.filter(([x, y]) => x >= 48 && y >= 48).length;
    const far = dots.filter(([x, y]) => x < 32 && y < 32).length;
    expect(near).toBeGreaterThan(far);
  });

  it("never fills a tile solid, so it reads as pixels and not a block", () => {
    const dots = ditherDots({ width: 8, height: 8, origin: "top-right" });
    // An 8px tile holds 16 dot slots.
    expect(dots.length).toBeLessThan(16);
  });

  it("starts from the middle of the right edge for origin right", () => {
    const dots = ditherDots({ width: 64, height: 32, origin: "right" });
    expect(dots.some(([x, y]) => x >= 60 && Math.abs(y - 16) <= 2)).toBe(true);
    // Nothing reaches the far corners at the left edge.
    expect(dots.some(([x, y]) => x < 8 && (y < 4 || y > 26))).toBe(false);
  });
});

describe("Dither", () => {
  it("is decoration only: hidden from screen readers and clicks", () => {
    const { container } = render(<Dither tone="red" />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("class")).toContain("pointer-events-none");
    expect(svg.getAttribute("class")).toContain("text-ui-tag-red-icon");
    expect(svg.querySelector("path")?.getAttribute("d")).toMatch(
      /^M\d+ \d+h2v2h-2z/,
    );
  });
});
