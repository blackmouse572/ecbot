import { render as rtlRender, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// _DataTable uses useLocation/useNavigate internally, so every render must
// sit under a Router.
const render = (ui: ReactElement) =>
  rtlRender(<MemoryRouter>{ui}</MemoryRouter>);

// jsdom doesn't ship ResizeObserver, which Radix's Drawer (used by the
// Medusa UI Drawer) and DropdownMenu (used by the ActionMenu) instantiate
// on mount. Stub a no-op implementation.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
type GlobalWithRO = typeof globalThis & {
  ResizeObserver: typeof ResizeObserverMock;
};
(globalThis as GlobalWithRO).ResizeObserver =
  (globalThis as GlobalWithRO).ResizeObserver ?? ResizeObserverMock;

// jsdom doesn't implement Element.scroll; the DataTable's pagination effect
// calls it on the scroll container after every page change.
if (!HTMLElement.prototype.scroll) {
  HTMLElement.prototype.scroll = () => {};
}

const createMutateAsync = vi.fn();
const updateMutateAsync = vi.fn();
const deleteMutateAsync = vi.fn();
const undoableRemove = vi.fn();

vi.mock("@/hooks/use-undoable-delete", () => ({
  useUndoableDelete: () => ({
    remove: undoableRemove,
    visible: <T,>(rows: T[]) => rows,
  }),
}));
const promptFn = vi.fn();

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

vi.mock("@/hooks/api/customer-tags", () => ({
  useCustomerTagList: vi.fn(),
  useCreateCustomerTag: vi.fn(() => ({
    mutateAsync: createMutateAsync,
    isPending: false,
  })),
  useUpdateCustomerTag: vi.fn(() => ({
    mutateAsync: updateMutateAsync,
    isPending: false,
  })),
  useDeleteCustomerTag: vi.fn(() => ({
    mutateAsync: deleteMutateAsync,
    isPending: false,
  })),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: { count?: number }) =>
      opts?.count === undefined ? key : `${key}:${opts.count}`,
  }),
}));

vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");
  return {
    ...actual,
    toast: { success: vi.fn(), error: vi.fn() },
    usePrompt: () => promptFn,
  };
});

// The ActionMenu from @repo/ui is published with classic-runtime JSX that
// doesn't import React. Vitest's transform fails on it ("React is not
// defined"). The behaviour we care about — picking an action — is the
// same whether the actions live in a dropdown or in a flat list of
// buttons, so stub ActionMenu with a flat list and assert on those.
vi.mock("@repo/ui/common-components", async () => {
  const actual = await vi.importActual<
    typeof import("@repo/ui/common-components")
  >("@repo/ui/common-components");
  type Action = { label: string; onClick?: () => void };
  type Group = { actions: Action[] };
  return {
    ...actual,
    ActionMenu: ({ groups }: { groups: Group[] }) => (
      <div data-testid="action-menu">
        {groups.flatMap((g) =>
          g.actions.map((a) => (
            <button key={a.label} type="button" onClick={a.onClick}>
              {a.label}
            </button>
          )),
        )}
      </div>
    ),
    // The real EmojiPickerButton opens a virtualized emoji-search popover
    // (frimousse) — not feasible/meaningful to drive in jsdom. Stub it as a
    // plain text field so tests can exercise the form's emoji value.
    EmojiPickerButton: ({
      value,
      onChange,
      "aria-label": ariaLabel,
    }: {
      value?: string | null;
      onChange: (emoji: string) => void;
      "aria-label"?: string;
    }) => (
      <input
        aria-label={ariaLabel}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    ),
  };
});

import {
  useCreateCustomerTag,
  useCustomerTagList,
  useDeleteCustomerTag,
  useUpdateCustomerTag,
} from "@/hooks/api/customer-tags";
import { CustomerTags } from "./customer-tags";

const useListMock = vi.mocked(useCustomerTagList);
const useCreateMock = vi.mocked(useCreateCustomerTag);
const useUpdateMock = vi.mocked(useUpdateCustomerTag);
const useDeleteMock = vi.mocked(useDeleteCustomerTag);

// Hook return types — used in `as unknown as ...` to satisfy the lint rule
// (no-explicit-any) without re-implementing every TanStack-Query field.
type UseListReturn = ReturnType<typeof useCustomerTagList>;
type UseCreateReturn = ReturnType<typeof useCreateCustomerTag>;
type UseUpdateReturn = ReturnType<typeof useUpdateCustomerTag>;
type UseDeleteReturn = ReturnType<typeof useDeleteCustomerTag>;

const vipTag = {
  id: "tag-vip",
  name: "VIP",
  emoji: "⭐",
  description: "High value",
  triggersHandoff: false,
  notifiesTeam: false,
  customerCount: 8,
};
const angryTag = {
  id: "tag-angry",
  name: "Angry",
  emoji: "🚨",
  description: "upset",
  triggersHandoff: true,
  notifiesTeam: false,
  customerCount: 0,
};
const orderPlacedTag = {
  id: "tag-order",
  name: "Order placed",
  emoji: "🛒",
  description: "Placed by the order tool",
  triggersHandoff: false,
  notifiesTeam: true,
};

beforeEach(() => {
  createMutateAsync.mockReset().mockResolvedValue({ id: "new-tag" });
  updateMutateAsync.mockReset().mockResolvedValue({ id: "tag-vip" });
  deleteMutateAsync.mockReset().mockResolvedValue(undefined);
  promptFn.mockReset();

  useCreateMock.mockReturnValue({
    mutateAsync: createMutateAsync,
    isPending: false,
  } as unknown as UseCreateReturn);
  useUpdateMock.mockReturnValue({
    mutateAsync: updateMutateAsync,
    isPending: false,
  } as unknown as UseUpdateReturn);
  useDeleteMock.mockReturnValue({
    mutateAsync: deleteMutateAsync,
    isPending: false,
  } as unknown as UseDeleteReturn);
});

afterEach(() => {
  vi.clearAllMocks();
});

// The mocked ActionMenu (above) renders edit/delete as flat buttons, so
// the tests can click them directly via getByRole("button", { name }).

describe("CustomerTags settings page", () => {
  it("renders one row per catalog tag from useCustomerTagList", () => {
    useListMock.mockReturnValue({
      tags: [vipTag, angryTag],
      isLoading: false,
    } as unknown as UseListReturn);

    render(<CustomerTags />);

    expect(screen.getByText("VIP")).toBeInTheDocument();
    expect(screen.getByText("High value")).toBeInTheDocument();
    expect(screen.getByText("Angry")).toBeInTheDocument();
    expect(screen.getByText("upset")).toBeInTheDocument();
  });

  // 10g: one column says what happens, instead of two Yes/No columns.
  it("says in one column what happens when the agent applies each tag", () => {
    useListMock.mockReturnValue({
      tags: [vipTag, angryTag, orderPlacedTag],
      isLoading: false,
    } as unknown as UseListReturn);

    render(<CustomerTags />);

    expect(
      screen.getByRole("columnheader", {
        name: "settings.customerTags.agentAction.column",
      }),
    ).toBeInTheDocument();
    const [, vip, angry, order] = screen.getAllByRole("row");
    expect(vip).toHaveTextContent(
      "settings.customerTags.agentAction.tag.label",
    );
    expect(angry).toHaveTextContent(
      "settings.customerTags.agentAction.handoff.label",
    );
    expect(order).toHaveTextContent(
      "settings.customerTags.agentAction.notify.label",
    );
  });

  it("links the customer count to the customer list filtered by the tag", () => {
    useListMock.mockReturnValue({
      tags: [vipTag, angryTag],
      isLoading: false,
    } as unknown as UseListReturn);

    render(<CustomerTags />);

    expect(
      screen.getByRole("link", {
        name: "settings.customerTags.customers.count:8",
      }),
    ).toHaveAttribute("href", "/lumi/customers?tag=tag-vip");
    // Nobody carries Angry: plain text, no link.
    expect(
      screen.getByText("settings.customerTags.customers.none"),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("shows each tag as a card with its choice and count on a phone", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({
        matches: true,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    useListMock.mockReturnValue({
      tags: [angryTag, orderPlacedTag],
      isLoading: false,
    } as unknown as UseListReturn);

    render(<CustomerTags />);

    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const [angry, order] = screen.getAllByRole("listitem");
    expect(angry).toHaveTextContent("Angry");
    expect(angry).toHaveTextContent(
      "settings.customerTags.agentAction.handoff.label",
    );
    expect(angry).toHaveTextContent("settings.customerTags.customers.none");
    expect(order).toHaveTextContent(
      "settings.customerTags.agentAction.notify.label",
    );
    vi.unstubAllGlobals();
  });

  it("has no description under the page title", () => {
    useListMock.mockReturnValue({
      tags: [vipTag],
      isLoading: false,
    } as unknown as UseListReturn);

    render(<CustomerTags />);

    expect(
      screen.queryByText("settings.customerTags.description"),
    ).not.toBeInTheDocument();
  });

  it("clicking 'Create tag' opens the Drawer form", async () => {
    useListMock.mockReturnValue({
      tags: [],
      isLoading: false,
    } as unknown as UseListReturn);
    const user = userEvent.setup();

    render(<CustomerTags />);

    // Drawer not open yet — the form fields are not in the doc.
    expect(
      screen.queryByLabelText("settings.customerTags.fields.name"),
    ).not.toBeInTheDocument();

    // The empty state offers its own create button next to the header one.
    expect(
      screen.getByText("settings.customerTags.emptyTitle"),
    ).toBeInTheDocument();
    const [createBtn] = screen.getAllByRole("button", {
      name: "settings.customerTags.actions.create",
    });
    await user.click(createBtn);

    expect(
      await screen.findByLabelText("settings.customerTags.fields.name"),
    ).toBeInTheDocument();
  });

  it("submitting the Create form calls useCreateCustomerTag with the trimmed payload", async () => {
    useListMock.mockReturnValue({
      tags: [],
      isLoading: false,
    } as unknown as UseListReturn);
    const user = userEvent.setup();

    render(<CustomerTags />);

    await user.click(
      screen.getAllByRole("button", {
        name: "settings.customerTags.actions.create",
      })[0],
    );

    const nameInput = await screen.findByLabelText(
      "settings.customerTags.fields.name",
    );
    const emojiInput = screen.getByLabelText(
      "settings.customerTags.fields.emoji",
    );
    const descInput = screen.getByLabelText(
      "settings.customerTags.fields.description",
    );

    await user.type(nameInput, "New Tag");
    await user.type(emojiInput, "🎯");
    await user.type(descInput, "Marketing target list");

    // New-tag drawer submit is labelled `actions.create`.
    const submit = screen
      .getAllByRole("button", { name: "actions.create" })
      .find((b) => b.getAttribute("type") === "submit");
    expect(submit).toBeDefined();
    await user.click(submit!);

    expect(createMutateAsync).toHaveBeenCalledTimes(1);
    const payload = createMutateAsync.mock.calls[0][0];
    expect(payload.name).toBe("New Tag");
    expect(payload.emoji).toBe("🎯");
    expect(payload.description).toBe("Marketing target list");
    expect(payload.triggersHandoff).toBe(false);
    expect(payload.notifiesTeam).toBe(false);
  });

  // #648: the client rejects with the axios error, so the 409 sits on
  // `response.status`, not on the error itself.
  it.each([
    { status: 409, inline: true },
    { status: 422, inline: false },
    { status: 500, inline: false },
  ])(
    "a $status on create shows the inline name error: $inline",
    async ({ status, inline }) => {
      useListMock.mockReturnValue({
        tags: [],
        isLoading: false,
      } as unknown as UseListReturn);
      createMutateAsync.mockRejectedValueOnce({ response: { status } });
      const { toast } = await import("@medusajs/ui");
      const user = userEvent.setup();

      render(<CustomerTags />);

      await user.click(
        screen.getAllByRole("button", {
          name: "settings.customerTags.actions.create",
        })[0],
      );
      await user.type(
        await screen.findByLabelText("settings.customerTags.fields.name"),
        "VIP",
      );
      await user.click(
        screen
          .getAllByRole("button", { name: "actions.create" })
          .find((b) => b.getAttribute("type") === "submit")!,
      );

      if (inline) {
        expect(
          await screen.findByText("settings.customerTags.errors.nameTaken"),
        ).toBeInTheDocument();
        expect(toast.error).not.toHaveBeenCalled();
      } else {
        expect(toast.error).toHaveBeenCalledWith(
          "settings.customerTags.toast.createFailed",
        );
        expect(
          screen.queryByText("settings.customerTags.errors.nameTaken"),
        ).not.toBeInTheDocument();
      }
    },
  );

  // #288: a tag can tell the team without handing the conversation over.
  it.each([
    { pick: "notify", triggersHandoff: false, notifiesTeam: true },
    { pick: "handoff", triggersHandoff: true, notifiesTeam: false },
  ])(
    "saves the $pick choice as the two flags",
    async ({ pick, triggersHandoff, notifiesTeam }) => {
      useListMock.mockReturnValue({
        tags: [],
        isLoading: false,
      } as unknown as UseListReturn);
      const user = userEvent.setup();

      render(<CustomerTags />);

      await user.click(
        screen.getAllByRole("button", {
          name: "settings.customerTags.actions.create",
        })[0],
      );
      await user.type(
        await screen.findByLabelText("settings.customerTags.fields.name"),
        "Order placed",
      );
      await user.click(
        screen.getByRole("radio", {
          name: new RegExp(`agentAction\\.${pick}\\.label`),
        }),
      );
      await user.click(
        screen
          .getAllByRole("button", { name: "actions.create" })
          .find((b) => b.getAttribute("type") === "submit")!,
      );

      const payload = createMutateAsync.mock.calls[0][0];
      expect(payload.triggersHandoff).toBe(triggersHandoff);
      expect(payload.notifiesTeam).toBe(notifiesTeam);
    },
  );

  it("opens the edit drawer on the tag's current choice", async () => {
    useListMock.mockReturnValue({
      tags: [angryTag],
      isLoading: false,
    } as unknown as UseListReturn);
    const user = userEvent.setup();

    render(<CustomerTags />);
    await user.click(screen.getByRole("button", { name: "actions.edit" }));

    expect(
      await screen.findByRole("radio", { name: /agentAction\.handoff\.label/ }),
    ).toBeChecked();
    expect(
      screen.getByRole("radio", { name: /agentAction\.tag\.label/ }),
    ).not.toBeChecked();
  });

  it("Edit (from the row's ActionMenu) opens the Drawer pre-filled and submit calls useUpdateCustomerTag", async () => {
    useListMock.mockReturnValue({
      tags: [vipTag],
      isLoading: false,
    } as unknown as UseListReturn);
    const user = userEvent.setup();

    render(<CustomerTags />);

    const editButton = screen.getByRole("button", { name: "actions.edit" });
    await user.click(editButton);

    const nameInput = (await screen.findByLabelText(
      "settings.customerTags.fields.name",
    )) as HTMLInputElement;
    expect(nameInput.value).toBe("VIP");

    const emojiInput = screen.getByLabelText(
      "settings.customerTags.fields.emoji",
    ) as HTMLInputElement;
    expect(emojiInput.value).toBe("⭐");

    await user.clear(nameInput);
    await user.type(nameInput, "VIP+");

    // Edit drawer submit is labelled `actions.save` (only "Create" mode uses
    // `actions.create`).
    const submit = screen
      .getAllByRole("button", { name: "actions.save" })
      .find((b) => b.getAttribute("type") === "submit");
    expect(submit).toBeDefined();
    await user.click(submit!);

    expect(updateMutateAsync).toHaveBeenCalledTimes(1);
    const payload = updateMutateAsync.mock.calls[0][0];
    expect(payload.name).toBe("VIP+");
    expect(payload.emoji).toBe("⭐");
    expect(payload.description).toBe("High value");
    expect(payload.triggersHandoff).toBe(false);
  });

  it("deletes a tag at once with Hoàn tác, without a confirm", async () => {
    useListMock.mockReturnValue({
      tags: [vipTag],
      isLoading: false,
    } as unknown as UseListReturn);

    const user = userEvent.setup();
    render(<CustomerTags />);
    await user.click(screen.getByRole("button", { name: "actions.delete" }));

    expect(promptFn).not.toHaveBeenCalled();
    expect(undoableRemove).toHaveBeenCalledWith(
      expect.objectContaining({ id: "tag-vip" }),
    );
    await undoableRemove.mock.calls[0][0].commit();
    expect(deleteMutateAsync).toHaveBeenCalledWith("tag-vip");
  });

  it("throws instead of offering to create a tag when loading fails", () => {
    const error = new Error("boom");
    useListMock.mockReturnValue({
      tags: [],
      isLoading: false,
      isError: true,
      error,
    } as unknown as UseListReturn);
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(() => render(<CustomerTags />)).toThrow(error);
  });
});
