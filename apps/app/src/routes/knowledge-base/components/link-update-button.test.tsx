import "@/i18n";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KB_LINK_ERRORS, KB_LINK_UPDATE_WAIT_MS } from "../constants";

const state = vi.hoisted(() => ({
  fresh: undefined as unknown,
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/hooks/api/knowledge-base", async () => ({
  ...(await vi.importActual<typeof import("@/hooks/api/knowledge-base")>(
    "@/hooks/api/knowledge-base",
  )),
  useKnowledgeItem: () => ({ item: state.fresh }),
  useUpdateKnowledgeLink: () => ({
    isPending: false,
    mutate: (_args: unknown, options: { onSuccess?: () => void }) =>
      options.onSuccess?.(),
  }),
}));
vi.mock("@medusajs/ui", async () => ({
  ...(await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui")),
  toast: state.toast,
}));

import { LinkUpdateButton } from "./link-update-button";

const BEFORE = "2026-12-28T06:00:00.000Z";
const sheet = (metadata: Record<string, unknown> = {}) =>
  ({
    id: "item-1",
    knowledgeBaseId: "kb-1",
    metadata: {
      link: { provider: "google_sheets", parts: [], rows: 1 },
      linkCheckedAt: BEFORE,
      ...metadata,
    },
  }) as unknown as KnowledgeItemResponseDto;

const renderButton = () => {
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <LinkUpdateButton item={sheet()} label="update" />
    </QueryClientProvider>,
  );
  const rerender = () =>
    view.rerender(
      <QueryClientProvider client={client}>
        <LinkUpdateButton item={sheet()} label="update" />
      </QueryClientProvider>,
    );
  return { rerender };
};
const button = () => screen.getByRole("button", { name: /Update now/ });

describe("LinkUpdateButton", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    state.fresh = undefined;
    state.toast.success.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("spins until the new copy lands, then says it updated", () => {
    const { rerender } = renderButton();
    fireEvent.click(button());
    expect(button()).toBeDisabled();

    state.fresh = sheet({ linkCheckedAt: "2026-12-28T09:00:00.000Z" });
    rerender();

    expect(button()).not.toBeDisabled();
    expect(state.toast.success).toHaveBeenCalledWith("File updated");
  });

  it("stops without a success toast when the update failed", () => {
    const { rerender } = renderButton();
    fireEvent.click(button());

    state.fresh = sheet({
      linkCheckedAt: "2026-12-28T09:00:00.000Z",
      linkError: KB_LINK_ERRORS.notShared,
    });
    rerender();

    expect(button()).not.toBeDisabled();
    expect(state.toast.success).not.toHaveBeenCalled();
  });

  it("lets go after the wait when nothing changes", () => {
    renderButton();
    fireEvent.click(button());
    expect(button()).toBeDisabled();

    act(() => vi.advanceTimersByTime(KB_LINK_UPDATE_WAIT_MS));

    expect(button()).not.toBeDisabled();
    expect(state.toast.success).not.toHaveBeenCalled();
  });
});
