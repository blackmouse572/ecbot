import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PostTimePicker } from "./post-time-picker";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));
vi.mock("@/hooks/use-date", () => ({
  useDate: () => ({ formatDate: (date: Date) => date.toISOString() }),
}));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date("2026-12-09T10:10"));
});
afterEach(() => vi.useRealTimers());

const open = async (value: string) => {
  const onChange = vi.fn();
  render(<PostTimePicker value={value} onChange={onChange} />);
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(
    screen.getByRole("button", { name: /marketing.compose.when.at/ }),
  );
  return { user, onChange };
};
const slot = (name: string) => screen.queryByRole("button", { name });

describe("PostTimePicker", () => {
  it("offers half hours, and only the ones still ahead today", async () => {
    const { user, onChange } = await open("2026-12-09T11:00");

    expect(slot("10:00")).toBeNull();
    expect(slot("11:00")).toHaveAttribute("aria-pressed", "true");
    await user.click(slot("10:30")!);

    expect(onChange).toHaveBeenCalledWith("2026-12-09T10:30");
    expect(slot("11:00")).toBeNull(); // closed
  });

  it("keeps a time that is off the half hour in the list", async () => {
    await open("2026-12-10T09:15");

    expect(slot("09:15")).toHaveAttribute("aria-pressed", "true");
    expect(slot("00:00")).toBeInTheDocument();
  });

  it("moves to the next free slot when the picked day makes the time past", async () => {
    const { user, onChange } = await open("2026-12-10T09:00");

    await user.click(screen.getByRole("button", { name: /December 9, 2026/ }));

    expect(onChange).toHaveBeenCalledWith("2026-12-09T10:30");
  });

  it("starts from tomorrow once today has no slot left", async () => {
    vi.setSystemTime(new Date("2026-12-09T23:40"));
    const { user, onChange } = await open("");

    await user.click(screen.getByRole("button", { name: /December 9, 2026/ }));

    expect(onChange).not.toHaveBeenCalled();
  });

  it("is named by the form label and its own value", () => {
    render(
      <>
        <span id="label">Time</span>
        <PostTimePicker
          id="trigger"
          aria-labelledby="label"
          value=""
          onChange={vi.fn()}
        />
      </>,
    );

    expect(
      screen.getByRole("button", { name: /Time .*compose.when.pick/ }),
    ).toBeInTheDocument();
  });
});
