import i18n from "@/i18n";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  facts: [] as unknown[],
  remove: vi.fn(),
  prompt: vi.fn(),
  canEdit: true,
}));

vi.mock("@/hooks/api/customer-facts", () => ({
  useCustomerFacts: () => ({
    facts: api.facts,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useDeleteCustomerFact: () => ({ mutateAsync: api.remove }),
  useCreateCustomerFact: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateCustomerFact: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@repo/auth", () => ({
  useAbility: () => ({ can: () => api.canEdit }),
}));
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    toast: { success: vi.fn(), error: vi.fn() },
    usePrompt: () => api.prompt,
  };
});
// The real menu opens in a portal; a flat list is enough to pick an action.
vi.mock("@repo/ui/common-components", async () => {
  const actual = await vi.importActual<
    typeof import("@repo/ui/common-components")
  >("@repo/ui/common-components");
  return {
    ...actual,
    ActionMenu: ({
      groups,
    }: {
      groups: { actions: { label: string; onClick: () => void }[] }[];
    }) =>
      groups
        .flatMap((g) => g.actions)
        .map((a) => (
          <button key={a.label} onClick={a.onClick}>
            {a.label}
          </button>
        )),
  };
});

import { FactsSection } from "./facts-section";

const recent = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString();
const old = new Date(Date.now() - 200 * 24 * 3600 * 1000).toISOString();

const fact = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  kind: "PREFERENCE",
  text: `fact ${id}`,
  source: "CLASSIFIER",
  createdAt: recent,
  updatedAt: recent,
  sourceMessageId: null,
  sourceConversationId: null,
  ...over,
});

describe("FactsSection", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    api.remove.mockReset();
    api.prompt.mockReset();
    api.canEdit = true;
  });

  it("lists allergies first, says who wrote each line, and flags old ones", () => {
    api.facts = [
      fact("pref", { text: "Thích bàn gần cửa sổ" }),
      fact("nut", {
        kind: "ALLERGY_DIET",
        text: "Con bị dị ứng đậu phộng",
        createdAt: old,
        updatedAt: old,
      }),
      fact("staff", {
        kind: "COMPANION",
        text: "Hay đi cùng ông bà",
        source: "STAFF",
      }),
    ];
    render(<FactsSection customerId="c1" />);

    const lines = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(lines[0]).toContain("Con bị dị ứng đậu phộng");
    expect(lines[0]).toContain("Dị ứng, ăn kiêng");
    expect(lines[0]).toContain("bot sẽ hỏi lại khách");
    expect(lines[1]).toContain("Thích bàn gần cửa sổ");
    expect(lines[1]).toContain("Bot ghi");
    expect(lines[1]).not.toContain("bot sẽ hỏi lại khách");
    expect(lines[2]).toContain("Nhân viên thêm");
    expect(screen.getByText("3/10")).toBeTruthy();
  });

  it("links to the message only when it is in the open conversation", async () => {
    api.facts = [
      fact("here", { sourceMessageId: "m1", sourceConversationId: "conv-1" }),
      fact("there", { sourceMessageId: "m2", sourceConversationId: "conv-2" }),
    ];
    const onViewMessage = vi.fn();
    render(
      <FactsSection
        customerId="c1"
        conversationId="conv-1"
        onViewMessage={onViewMessage}
      />,
    );

    const links = screen.getAllByText("Xem tin nhắn");
    expect(links).toHaveLength(1);
    await userEvent.setup().click(links[0]);
    expect(onViewMessage).toHaveBeenCalledWith("m1");
  });

  it("hides the add button once 10 facts are kept", () => {
    api.facts = Array.from({ length: 10 }, (_, i) => fact(`f${i}`));
    render(<FactsSection customerId="c1" />);

    expect(screen.queryByLabelText("Thêm ghi nhớ")).toBeNull();
  });

  it("shows the empty hint with an add button", () => {
    api.facts = [];
    render(<FactsSection customerId="c1" />);

    expect(screen.getByText(/Chưa có ghi nhớ/)).toBeTruthy();
    expect(screen.getByLabelText("Thêm ghi nhớ")).toBeTruthy();
  });

  it("deletes after the confirm", async () => {
    api.facts = [fact("f1")];
    api.prompt.mockResolvedValue(true);
    render(<FactsSection customerId="c1" />);

    await userEvent.setup().click(screen.getByText("Xóa"));

    expect(api.prompt).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Xóa ghi nhớ "fact f1"?' }),
    );
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith("f1"));
  });

  it("offers no changes to someone who can't edit customers", () => {
    api.canEdit = false;
    api.facts = [fact("f1")];
    render(<FactsSection customerId="c1" />);

    expect(screen.queryByText("Xóa")).toBeNull();
    expect(screen.queryByLabelText("Thêm ghi nhớ")).toBeNull();
  });
});
