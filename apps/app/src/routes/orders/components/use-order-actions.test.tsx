import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { cancel, prompt, toastSuccess } = vi.hoisted(() => ({
  cancel: vi.fn(),
  prompt: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useConfirmOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelOrder: () => ({ mutateAsync: cancel, isPending: false }),
}));
vi.mock("@medusajs/ui", () => ({
  usePrompt: () => prompt,
  toast: { success: toastSuccess, error: vi.fn() },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { useOrderActions } from "./use-order-actions";

describe("useOrderActions", () => {
  afterEach(() => vi.clearAllMocks());

  it("drops Ecbot's waiting guess without asking", async () => {
    const { result } = renderHook(() =>
      useOrderActions({
        id: "o1",
        code: "DH-0001",
        source: "CHAT",
        status: "PENDING",
      }),
    );

    expect(result.current.isGuess).toBe(true);
    await result.current.cancel();
    expect(prompt).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith("orders.actions.dismissed");
  });

  it("asks before cancelling a confirmed order that began as a guess", async () => {
    prompt.mockResolvedValue(true);
    const { result } = renderHook(() =>
      useOrderActions({
        id: "o1",
        code: "DH-0001",
        source: "CHAT",
        status: "CONFIRMED",
      }),
    );

    expect(result.current.isGuess).toBe(false);
    await result.current.cancel();
    expect(prompt).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledWith("orders.actions.cancelled");
  });
});
