import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FollowupBell } from "./followup-bell";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { when?: string }) =>
      opts?.when ? `${key}:${opts.when}` : key,
    i18n: { language: "en" },
  }),
}));

const inHalfAnHour = new Date(Date.now() + 30 * 60_000 + 10_000).toISOString();

describe("FollowupBell", () => {
  it("names when the reminder goes out", () => {
    render(<FollowupBell scheduledAt={inHalfAnHour} onClick={vi.fn()} />);

    const bell = screen.getByRole("button", {
      name: /conversations\.customer\.panel\.followups\.bell:(Today|Tomorrow), .* · in 30 minutes/,
    });
    expect(bell).toHaveTextContent("in 30 minutes");
  });

  it("asks to show the reminder when clicked", async () => {
    const onClick = vi.fn();
    render(<FollowupBell scheduledAt={inHalfAnHour} onClick={onClick} />);

    await userEvent.click(screen.getByRole("button"));

    expect(onClick).toHaveBeenCalled();
  });
});
