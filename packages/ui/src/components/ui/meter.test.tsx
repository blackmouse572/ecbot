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
  it("is thinner at sm", () => {
    const { container } = render(
      <Meter value={1} max={2}>
        <Meter.Track size="sm" />
      </Meter>,
    );

    expect(container.querySelector("[role=meter] div")!.className).toContain(
      "h-1",
    );
  });
});

describe("Meter.Segments", () => {
  it("draws each part as its share of max", () => {
    const { container } = render(
      <Meter value={60} max={200}>
        <Meter.Track>
          <Meter.Segments
            segments={[
              { value: 100, className: "bg-a" },
              { value: 20, className: "bg-b" },
            ]}
          />
        </Meter.Track>
      </Meter>,
    );

    const parts = [...container.querySelectorAll("[data-segment]")];
    expect(parts.map((part) => (part as HTMLElement).style.width)).toEqual([
      "50%",
      "10%",
    ]);
    expect(parts[1]!.className).toContain("bg-b");
  });
});
