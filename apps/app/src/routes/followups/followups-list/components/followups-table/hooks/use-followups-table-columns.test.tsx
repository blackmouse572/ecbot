import { render, renderHook, screen } from "@testing-library/react";
import type { CellContext } from "@tanstack/react-table";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { FollowupListResponseDto } from "@/hooks/api/followups";
import { useFollowupsTableColumns } from "./use-followups-table-columns";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

const timeCell = (followup: Partial<FollowupListResponseDto>) => {
  const { result } = renderHook(() => useFollowupsTableColumns());
  const column = result.current.find((c) => c.id === "firesIn");
  const cell = column?.cell as (
    context: CellContext<FollowupListResponseDto, unknown>,
  ) => ReactNode;

  return cell({
    row: { original: followup },
  } as CellContext<FollowupListResponseDto, unknown>);
};

// The inbox says when a pending follow-up goes out, as a clock time.
describe("followups table time column", () => {
  it("shows the clock time and how long until a pending follow-up fires", () => {
    const scheduledAt = new Date(Date.now() + 28 * 60_000 + 10_000);
    render(
      <>
        {timeCell({
          status: "SCHEDULED",
          scheduledAt: scheduledAt.toISOString(),
          firesInMinutes: 28,
        })}
      </>,
    );

    const clock = new Intl.DateTimeFormat("en", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(scheduledAt);
    expect(screen.getByText(new RegExp(`, ${clock}$`))).toBeInTheDocument();
    expect(screen.getByText("in 28 minutes")).toBeInTheDocument();
  });
});
