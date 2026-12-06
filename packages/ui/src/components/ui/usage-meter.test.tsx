import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UsageMeter, usageState } from "./usage-meter";

describe("usageState", () => {
  it("is ok below warnAt, warn from it, limit at 100", () => {
    expect(usageState(79)).toBe("ok");
    expect(usageState(80)).toBe("warn");
    expect(usageState(100)).toBe("limit");
    expect(usageState(60, 0.5)).toBe("warn");
  });
});

describe("UsageMeter", () => {
  const sources = [
    { label: "Trang Facebook", value: 38 },
    { label: "Khác", value: 4 },
  ];

  it("names its meter by the title and lists the sources", () => {
    render(
      <UsageMeter
        title="Mức sử dụng"
        plan="Growth"
        value={74}
        unit="quota token đã dùng"
        sources={sources}
      />,
    );

    const meter = screen.getByRole("meter", { name: "Mức sử dụng" });
    expect(meter.getAttribute("aria-valuenow")).toBe("74");
    expect(screen.getByText("Growth")).toBeTruthy();
    expect(screen.getByText("74%")).toBeTruthy();
    expect(screen.getByText("Trang Facebook")).toBeTruthy();
    expect(screen.getByText("38%")).toBeTruthy();
  });

  it("hands the state to the footer and shows the state badge", () => {
    const status = vi.fn((state: string) => `status ${state}`);
    const action = vi.fn((state: string) => <button>{state}</button>);
    render(
      <UsageMeter
        title="Mức sử dụng"
        value={86}
        badge={{ warn: "Sắp hết", limit: "Đã hết" }}
        status={status}
        action={action}
      />,
    );

    expect(screen.getByText("Sắp hết")).toBeTruthy();
    expect(screen.queryByText("Đã hết")).toBeNull();
    expect(screen.getByText("status warn")).toBeTruthy();
    expect(screen.getByRole("button", { name: "warn" })).toBeTruthy();
  });

  it("has no badge while ok", () => {
    render(
      <UsageMeter
        title="Mức sử dụng"
        value={10}
        badge={{ warn: "Sắp hết", limit: "Đã hết" }}
      />,
    );
    expect(screen.queryByText("Sắp hết")).toBeNull();
  });
});

describe("UsageMeter.Limit", () => {
  it("shows used of limit as a meter", () => {
    render(<UsageMeter.Limit label="Kênh" used={2} limit={5} />);
    const meter = screen.getByRole("meter", { name: "Kênh" });
    expect(meter.getAttribute("aria-valuenow")).toBe("2");
    expect(screen.getByText("2 / 5")).toBeTruthy();
  });

  it("formats the numbers with the given formatter", () => {
    render(
      <UsageMeter.Limit
        label="Dung lượng"
        used={120}
        limit={500}
        format={(n) => `${n} MB`}
      />,
    );
    expect(screen.getByText("120 MB / 500 MB")).toBeTruthy();
  });

  it("has no meter when unlimited", () => {
    render(
      <UsageMeter.Limit
        label="Kênh"
        used={7}
        limit={null}
        unlimitedLabel="7, không giới hạn"
      />,
    );
    expect(screen.queryByRole("meter")).toBeNull();
    expect(screen.getByText("7, không giới hạn")).toBeTruthy();
  });
});
