import i18n from "@/i18n";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  facts: [] as unknown[],
  remove: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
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
  useDeleteCustomerFact: () => ({ mutate: api.remove }),
  useCreateCustomerFact: () => ({ mutate: api.create, isPending: false }),
  useUpdateCustomerFact: () => ({ mutate: api.update, isPending: false }),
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
  ...over,
});

describe("FactsSection", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("vi");
    api.remove.mockReset();
    api.create.mockReset();
    api.update.mockReset();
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

  it("links to the message only when it is loaded in the thread", async () => {
    api.facts = [
      fact("here", { sourceMessageId: "m1" }),
      fact("older", { sourceMessageId: "m2" }),
    ];
    const onViewMessage = vi.fn();
    render(
      <FactsSection
        customerId="c1"
        onViewMessage={onViewMessage}
        hasMessage={(id) => id === "m1"}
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

  it("says in one line what lands here, with an add button", () => {
    api.facts = [];
    render(<FactsSection customerId="c1" />);

    expect(screen.queryByText(/Chưa có điều thú vị nào về khách/)).toBeNull();
    expect(
      screen.getByText(
        "Agent sẽ ghi lại khi khách kể sở thích, dị ứng, dịp đặc biệt.",
      ),
    ).toBeTruthy();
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
    await waitFor(() =>
      expect(api.remove).toHaveBeenCalledWith("f1", expect.anything()),
    );
  });

  it("offers no changes to someone who can't edit customers", () => {
    api.canEdit = false;
    api.facts = [fact("f1")];
    render(<FactsSection customerId="c1" />);

    expect(screen.queryByText("Xóa")).toBeNull();
    expect(screen.queryByLabelText("Thêm ghi nhớ")).toBeNull();
  });

  it("adds a fact with the kind picked and the text trimmed", async () => {
    api.facts = [];
    api.create.mockResolvedValue({});
    render(<FactsSection customerId="c1" />);
    const user = userEvent.setup();

    await user.click(screen.getByLabelText("Thêm ghi nhớ"));
    await user.type(
      await screen.findByRole("textbox", { name: "Nội dung" }),
      "  Con bị dị ứng đậu phộng  ",
    );
    await user.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(api.create).toHaveBeenCalledWith(
        {
          kind: "PREFERENCE",
          text: "Con bị dị ứng đậu phộng",
        },
        expect.anything(),
      ),
    );
  });

  it("saves an edit against the fact's id", async () => {
    api.facts = [fact("f1", { kind: "COMPANION", text: "Hay đi cùng mẹ" })];
    api.update.mockResolvedValue({});
    render(<FactsSection customerId="c1" />);
    const user = userEvent.setup();

    await user.click(screen.getByText("Chỉnh sửa"));
    const text = await screen.findByRole("textbox", { name: "Nội dung" });
    await user.clear(text);
    await user.type(text, "Hay đi cùng ông bà");
    await user.click(screen.getByRole("button", { name: "Lưu" }));

    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith(
        { factId: "f1", kind: "COMPANION", text: "Hay đi cùng ông bà" },
        expect.anything(),
      ),
    );
  });
});
