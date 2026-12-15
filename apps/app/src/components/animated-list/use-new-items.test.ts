import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useNewItems } from "./use-new-items";

describe("useNewItems", () => {
  it("treats nothing as new while loading or in the first loaded list", () => {
    const { result, rerender } = renderHook(
      ({ ids }: { ids?: string[] }) => useNewItems(ids),
      { initialProps: { ids: undefined as string[] | undefined } },
    );
    expect(result.current("a")).toBe(false);

    // The first answer lands after the panel opened: no tint.
    rerender({ ids: ["a", "b"] });
    expect(result.current("a")).toBe(false);
    expect(result.current("b")).toBe(false);
  });

  it("marks only items that arrive after the first load", () => {
    const { result, rerender } = renderHook(
      ({ ids }: { ids?: string[] }) => useNewItems(ids),
      { initialProps: { ids: ["a"] as string[] | undefined } },
    );

    rerender({ ids: ["a", "c"] });
    expect(result.current("a")).toBe(false);
    expect(result.current("c")).toBe(true);
  });

  it("does not mark an item that comes back after a failed removal", () => {
    const { result, rerender } = renderHook(
      ({ ids }: { ids?: string[] }) => useNewItems(ids),
      { initialProps: { ids: ["a", "b"] as string[] | undefined } },
    );

    rerender({ ids: ["a"] });
    rerender({ ids: ["a", "b"] });
    expect(result.current("b")).toBe(false);
  });
});
