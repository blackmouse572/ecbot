import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UsageMeter, usageState } from "./usage-meter";

const plain = (percent: number) => `${percent}%`;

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
    { label: "Trang Facebook", value: 48 },
    { label: "Khác", value: 26 },
  ];

  it("names its meter by the title and shows the plan, percent and sources", () => {
    render(
      <UsageMeter
        title="Mức sử dụng"
        plan="Growth"
        aside={<span>Gia hạn sau 9 ngày</span>}
        value={74}
        unit="quota token đã dùng"
        sources={sources}
        format={plain}
      />,
    );

    const meter = screen.getByRole("meter", { name: "Mức sử dụng" });
    expect(meter.getAttribute("aria-valuenow")).toBe("74");
    expect(screen.getByText("Growth")).toBeTruthy();
    expect(screen.getByText("Gia hạn sau 9 ngày")).toBeTruthy();
    expect(screen.getByText("74%")).toBeTruthy();
    expect(screen.getByText("Trang Facebook")).toBeTruthy();
    expect(screen.getByText("48%")).toBeTruthy();
  });

  it("draws one bar part per source, in chart colours, and the warnAt mark", () => {
    const { container } = render(
      <UsageMeter title="Mức sử dụng" value={74} sources={sources} />,
    );

    const track = container.querySelector("[role=meter] .relative")!;
    const row = track.firstElementChild!;

    const [facebook, other, rest] = [
      ...row.querySelectorAll<HTMLElement>(":scope > div"),
    ];

    expect(facebook!.className).toContain("bg-(--chart-1)");
    expect(other!.className).toContain("bg-(--chart-2)");
    expect(rest!.style.flexGrow).toBe("26");

    const mark = track.querySelector<HTMLElement>(":scope > [aria-hidden]")!;
    expect(mark.style.left).toBe("80%");
  });

  it("formats percentages for the locale by default", () => {
    render(<UsageMeter title="Mức sử dụng" value={12.5} />);

    const expected = new Intl.NumberFormat(undefined, {
      style: "percent",
      maximumFractionDigits: 1,
    }).format(0.125);

    expect(screen.getByText(expected)).toBeTruthy();
  });

  it("clamps a value past 100 in the text as well as the meter", () => {
    render(<UsageMeter title="Mức sử dụng" value={130} format={plain} />);

    expect(screen.getByText("100%")).toBeTruthy();
    expect(screen.getByRole("meter").getAttribute("aria-valuenow")).toBe("100");
  });

  it.each([
    [10, "ok", null],
    [86, "warn", "Sắp hết"],
    [100, "limit", "Đã hết"],
  ])(
    "at %i%% hands %s to the footer and shows its badge",
    (value, state, badge) => {
      const status = vi.fn((current: string) => `status ${current}`);
      const action = vi.fn((current: string) => <button>{current}</button>);
      render(
        <UsageMeter
          title="Mức sử dụng"
          value={value}
          badge={{ warn: "Sắp hết", limit: "Đã hết" }}
          status={status}
          action={action}
        />,
      );

      expect(screen.getByText(`status ${state}`)).toBeTruthy();
      expect(screen.getByRole("button", { name: state })).toBeTruthy();

      for (const text of ["Sắp hết", "Đã hết"]) {
        expect(screen.queryByText(text) !== null).toBe(text === badge);
      }
    },
  );

  it("lets a footer render an element without nesting it in a paragraph", () => {
    const { container } = render(
      <UsageMeter
        title="Mức sử dụng"
        value={10}
        status={() => <p>Còn đủ dùng</p>}
      />,
    );

    expect(container.querySelector("p p")).toBeNull();
    expect(screen.getByText("Còn đủ dùng")).toBeTruthy();
  });

  it("gives its Limit rows the card's warnAt", () => {
    const { container } = render(
      <UsageMeter title="Mức sử dụng" value={10} warnAt={0.9}>
        <UsageMeter.Limit label="Kênh" used={17} limit={20} />
      </UsageMeter>,
    );

    const rows = container.querySelectorAll("[role=meter]");
    const indicator = rows[1]!.querySelector(".h-full")!;
    expect(indicator.className).toContain("bg-ui-tag-green-icon");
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

  it("turns the numbers red once the limit is reached", () => {
    render(<UsageMeter.Limit label="Thành viên" used={3} limit={3} />);

    expect(screen.getByText("3 / 3").className).toContain("text-ui-fg-error");
  });

  it("is full from the start when the limit is zero", () => {
    render(<UsageMeter.Limit label="Kênh" used={0} limit={0} />);

    const meter = screen.getByRole("meter", { name: "Kênh" });
    expect(meter.getAttribute("aria-valuenow")).toBe("1");
    expect(meter.getAttribute("aria-valuemax")).toBe("1");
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
