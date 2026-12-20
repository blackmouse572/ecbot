import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCopyToClipboard } from "./use-copy-to-clipboard";

describe("useCopyToClipboard", () => {
  const writeText = vi.fn(async (_value: string) => undefined);

  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockClear();
    Object.assign(navigator, { clipboard: { writeText } });
  });

  afterEach(() => vi.useRealTimers());

  it("copies the value and reports it as copied", async () => {
    const { result } = renderHook(() => useCopyToClipboard());

    await act(async () => result.current.copyToClipboard("hello"));

    expect(writeText).toHaveBeenCalledWith("hello");
    expect(result.current.isCopied).toBe(true);
  });

  it("goes back to not copied after the timeout", async () => {
    const { result } = renderHook(() => useCopyToClipboard({ timeout: 1500 }));
    await act(async () => result.current.copyToClipboard("hello"));

    act(() => vi.advanceTimersByTime(1500));

    expect(result.current.isCopied).toBe(false);
  });

  it("copies nothing for an empty value", async () => {
    const { result } = renderHook(() => useCopyToClipboard());

    await act(async () => result.current.copyToClipboard(""));

    expect(writeText).not.toHaveBeenCalled();
    expect(result.current.isCopied).toBe(false);
  });

  it("stays quiet when the browser refuses the copy", async () => {
    writeText.mockRejectedValueOnce(new Error("denied"));
    const { result } = renderHook(() => useCopyToClipboard());

    await act(async () => result.current.copyToClipboard("hello"));

    expect(result.current.isCopied).toBe(false);
  });
});
