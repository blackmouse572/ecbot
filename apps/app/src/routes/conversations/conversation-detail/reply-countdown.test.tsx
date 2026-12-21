import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReplyCountdown } from "./reply-countdown";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { time?: string }) =>
      opts?.time ? `${key} ${opts.time}` : key,
  }),
}));

describe("ReplyCountdown", () => {
  const now = new Date("2026-01-02T00:00:00Z").getTime();
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });
  afterEach(() => vi.useRealTimers());

  it("shows the minutes and seconds left, ticking down", () => {
    render(<ReplyCountdown deadline={now + 272_000} />);
    expect(
      screen.getByText("conversations.composer.kakaoTimeLeft 4:32"),
    ).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3_000));
    expect(
      screen.getByText("conversations.composer.kakaoTimeLeft 4:29"),
    ).toBeInTheDocument();
  });

  it("shows nothing once the time is up", () => {
    const { container } = render(<ReplyCountdown deadline={now + 1_000} />);
    act(() => vi.advanceTimersByTime(2_000));
    expect(container).toBeEmptyDOMElement();
  });
});
