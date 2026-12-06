import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Meter } from "./meter";

describe("Meter", () => {
  it("adds no stray text to the meter (Base UI's hidden 'x' placeholder)", () => {
    const { container } = render(
      <Meter value={40} max={100}>
        <Meter.Label>Tokens</Meter.Label>
        <Meter.Value />
        <Meter.Track>
          <Meter.Indicator />
        </Meter.Track>
      </Meter>,
    );

    const meter = screen.getByRole("meter");

    expect(meter.textContent).toBe("Tokens40%");

    const hiddenX = [...container.querySelectorAll("span")].filter(
      (span) => span.textContent === "x",
    );

    expect(hiddenX).toHaveLength(0);
  });

  it("is named by its label and reads out its value", () => {
    render(
      <Meter value={40} max={100} className="mt-4">
        <Meter.Label>Tokens</Meter.Label>
        <Meter.Track>
          <Meter.Indicator />
        </Meter.Track>
      </Meter>,
    );

    const meter = screen.getByRole("meter", { name: "Tokens" });

    expect(meter.getAttribute("aria-valuenow")).toBe("40");
    expect(meter.getAttribute("aria-valuetext")).toBe("40%");
    expect(meter.className).toContain("mt-4");
  });
});

describe("Meter tone auto", () => {
  const indicatorAt = (value: number, warnAt?: number) => {
    const { container, unmount } = render(
      <Meter value={value} max={10} warnAt={warnAt}>
        <Meter.Track>
          <Meter.Indicator tone="auto" />
        </Meter.Track>
      </Meter>,
    );

    const className = container.querySelector(
      "[role=meter] div div",
    )!.className;

    unmount();

    return className;
  };

  it("is green below warnAt, orange from it, red when full", () => {
    expect(indicatorAt(7)).toContain("bg-ui-tag-green-icon");
    expect(indicatorAt(8)).toContain("bg-ui-tag-orange-icon");
    expect(indicatorAt(10)).toContain("bg-ui-tag-red-icon");
  });

  it("takes its warning point from warnAt", () => {
    expect(indicatorAt(5, 0.5)).toContain("bg-ui-tag-orange-icon");
  });
});

describe("Meter.Track size", () => {
  const trackOf = (size?: "sm" | "md") => {
    const { container, unmount } = render(
      <Meter value={1} max={2}>
        <Meter.Track size={size} />
      </Meter>,
    );

    const className = container.querySelector("[role=meter] div")!.className;

    unmount();

    return className;
  };

  it("is h-2 by default and h-1 at sm", () => {
    expect(trackOf()).toContain("h-2");
    expect(trackOf("sm")).toContain("h-1");
  });
});

describe("Meter.Segments", () => {
  const partsOf = (segments: { label: string; value: number }[]) => {
    const { container, unmount } = render(
      <Meter value={60} max={200}>
        <Meter.Track>
          <Meter.Segments
            segments={segments.map((segment, index) => ({
              ...segment,
              className: `bg-${index}`,
            }))}
          />
        </Meter.Track>
      </Meter>,
    );

    const row = container.querySelector("[role=meter] div > div")!;

    const parts = [...row.querySelectorAll<HTMLElement>(":scope > div")].map(
      (part) => ({ grow: part.style.flexGrow, className: part.className }),
    );

    unmount();

    return parts;
  };

  it("sizes each part by its share of max and leaves the rest empty", () => {
    const parts = partsOf([
      { label: "a", value: 100 },
      { label: "b", value: 20 },
    ]);

    expect(parts.map((part) => part.grow)).toEqual(["100", "20", "80"]);
    expect(parts[1]!.className).toContain("bg-1");
  });

  it("fills the track in proportion when the parts add up past max", () => {
    const parts = partsOf([
      { label: "a", value: 150 },
      { label: "b", value: 100 },
    ]);

    expect(parts.map((part) => part.grow)).toEqual(["150", "100"]);
  });
});
