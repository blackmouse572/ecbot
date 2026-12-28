import "@/i18n";
import type { KnowledgeItemResponseDto } from "@repo/client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { updates, toast } = vi.hoisted(() => ({
  updates: [] as unknown[],
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@/hooks/api/knowledge-base", () => ({
  KNOWLEDGE_ITEM_PENDING_STATUSES: ["READY", "PROCESSING"],
  useUpdateKnowledgeItem: () => ({
    isPending: false,
    mutateAsync: async (dto: unknown) => {
      updates.push(dto);
    },
  }),
}));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "shop" }),
}));
vi.mock("@medusajs/ui", async () => ({
  ...(await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui")),
  toast,
}));

import { KnowledgeSendSwitch } from "./knowledge-send-switch";

const item = (
  overrides: Partial<KnowledgeItemResponseDto> = {},
): KnowledgeItemResponseDto =>
  ({
    id: "item-1",
    knowledgeBaseId: "kb-1",
    type: "FILE",
    title: "Menu",
    status: "COMPLETED",
    attachment: { key: "k", mime: "application/pdf" },
    metadata: { fileName: "menu.pdf" },
    ...overrides,
  }) as KnowledgeItemResponseDto;

describe("KnowledgeSendSwitch", () => {
  beforeEach(() => {
    updates.length = 0;
    toast.success.mockReset();
  });

  it("turns sending on for a document and says when it takes effect", async () => {
    render(<KnowledgeSendSwitch item={item()} />);

    const toggle = screen.getByRole("switch", { name: "Send to customers" });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);

    await waitFor(() => expect(updates).toEqual([{ sendable: true }]));
    expect(toast.success).toHaveBeenCalledWith(
      "Your agent can send this file once processing is done.",
    );
  });

  it("shows sending as on and turns it off", async () => {
    render(
      <KnowledgeSendSwitch
        item={item({ metadata: { fileName: "menu.pdf", sendable: true } })}
      />,
    );

    const toggle = screen.getByRole("switch", { name: "Send to customers" });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    await waitFor(() => expect(updates).toEqual([{ sendable: false }]));
  });

  it("waits while the file is being processed", () => {
    render(<KnowledgeSendSwitch item={item({ status: "PROCESSING" })} />);

    expect(
      screen.getByRole("switch", { name: "Send to customers" }),
    ).toBeDisabled();
  });

  it("shows an image as sent until it is turned off", async () => {
    render(
      <KnowledgeSendSwitch
        item={item({
          type: "MEDIA",
          attachment: { key: "k", mime: "image/png" },
        } as never)}
      />,
    );

    const toggle = screen.getByRole("switch", { name: "Send to customers" });
    expect(toggle).toBeChecked();
    fireEvent.click(toggle);

    await waitFor(() => expect(updates).toEqual([{ sendable: false }]));
  });

  it("is hidden for text, which has no file to send", () => {
    const { container } = render(
      <KnowledgeSendSwitch
        item={item({ type: "TEXT", attachment: null } as never)}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
