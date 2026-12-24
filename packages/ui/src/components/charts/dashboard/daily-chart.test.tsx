import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

// Recharts draws nothing in jsdom (no size), so record what the axis is given.
const yAxis = vi.hoisted(() => ({ props: undefined as unknown }));
vi.mock("../evilcharts/recharts-bar-chart", () => {
  const Chart = ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  );
  return {
    EvilBarChart: Object.assign(Chart, {
      Grid: () => null,
      XAxis: () => null,
      YAxis: (props: unknown) => {
        yAxis.props = props;
        return null;
      },
      Tooltip: () => null,
      Legend: () => null,
      Bar: () => null,
    }),
  };
});

import { DailyChart } from "./daily-chart";

const rows = [
  { day: "2026-12-01", customers: 1 },
  { day: "2026-12-02", customers: 3 },
];

describe("DailyChart", () => {
  // A count of customers never reads 0,8 or 2,3 on the axis.
  it("counts in whole numbers", () => {
    render(
      <DailyChart
        title="Khách mới"
        rows={rows}
        views={[
          {
            value: "customers",
            label: "Khách",
            series: [{ key: "customers", label: "Khách", color: "blue" }],
          },
        ]}
        emptyLabel="Chưa có khách"
      />,
    );

    expect(yAxis.props).toMatchObject({ allowDecimals: false });
  });

  it("keeps fractions on a percent view, where the axis runs 0 to 1", () => {
    render(
      <DailyChart
        title="Tỷ lệ"
        rows={rows}
        views={[
          {
            value: "share",
            label: "Tỷ lệ",
            stackType: "percent",
            series: [{ key: "customers", label: "Khách", color: "blue" }],
          },
        ]}
        emptyLabel="Chưa có khách"
      />,
    );

    expect(yAxis.props).toMatchObject({ allowDecimals: true });
  });
});
