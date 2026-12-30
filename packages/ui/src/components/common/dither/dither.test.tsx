import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Dither } from "./dither";
import { DITHER_LEVELS } from "./dither-levels";

describe("DITHER_LEVELS", () => {
  it("puts one 2px dot per level on its own spot of the 8px tile", () => {
    expect(DITHER_LEVELS).toHaveLength(16);
    const spots = new Set(DITHER_LEVELS.map(([x, y]) => `${x},${y}`));
    expect(spots.size).toBe(16);
    for (const [x, y] of DITHER_LEVELS) {
      expect(x % 2).toBe(0);
      expect(y % 2).toBe(0);
      expect(x).toBeLessThan(8);
      expect(y).toBeLessThan(8);
    }
  });
});

describe("Dither", () => {
  const ellipses = (svg: SVGElement) =>
    [...svg.querySelectorAll("ellipse")].map((e) => ({
      cx: e.getAttribute("cx"),
      cy: e.getAttribute("cy"),
      rx: Number(e.getAttribute("rx")),
      ry: Number(e.getAttribute("ry")),
    }));

  it("fills the card and is decoration only", () => {
    const { container } = render(<Dither tone="red" rx={300} ry={120} />);
    const box = container.firstElementChild!;
    expect(box.getAttribute("aria-hidden")).toBe("true");
    const cls = box.getAttribute("class");
    expect(cls).toContain("pointer-events-none");
    expect(cls).toContain("inset-0");
    expect(cls).toContain("-z-10");
    expect(cls).toContain("text-ui-tag-red-icon");
  });

  it("stacks 16 levels that shrink by the design's step, densest at the centre", () => {
    const { container } = render(
      <Dither tone="blue" cy="100%" rx={300} ry={120} />,
    );
    const svg = container.querySelector("svg")!;
    const levels = ellipses(svg);
    expect(levels).toHaveLength(16);
    expect(levels[0]).toEqual({ cx: "100%", cy: "100%", rx: 300, ry: 120 });
    levels.forEach((level, k) => {
      expect(level.rx).toBe(Math.round(300 * 0.857 ** k));
      expect(level.ry).toBe(Math.round(120 * 0.857 ** k));
    });
    expect(svg.querySelector("g")?.getAttribute("opacity")).toBe("0.24");
    expect(svg.querySelectorAll("pattern rect")).toHaveLength(16);
    expect(svg.querySelector("pattern")?.getAttribute("width")).toBe("8");
  });

  it("starts at the top-right corner unless told otherwise", () => {
    const { container } = render(<Dither tone="orange" rx={80} ry={48} />);
    const [first] = ellipses(container.querySelector("svg")!);
    expect(first).toMatchObject({ cx: "100%", cy: "0" });
  });

  it("gives each dither its own pattern ids, so two on a page never mix", () => {
    const { container } = render(
      <>
        <Dither tone="blue" rx={100} ry={40} />
        <Dither tone="green" rx={200} ry={80} />
      </>,
    );
    const svgs = [...container.querySelectorAll("svg")];
    expect(svgs).toHaveLength(2);
    const firstId = (svg: Element) => svg.querySelector("pattern")!.id;
    expect(firstId(svgs[0]!)).not.toBe(firstId(svgs[1]!));
    // Every fill points at a pattern inside its own svg.
    for (const svg of svgs) {
      for (const rect of svg.querySelectorAll("g rect")) {
        const id = rect.getAttribute("fill")!.slice(5, -1);
        expect(svg.querySelector(`[id="${id}"]`)).not.toBeNull();
      }
    }
  });
});
