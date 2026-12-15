import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@medusajs/ui";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";

// The panel links to the full customer page and to each channel's
// conversation, so it renders inside a router with a workspace slug.
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "acme" }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  useConversations: () => ({
    conversations: [],
    isPending: false,
    isError: false,
  }),
  useConversation: () => ({
    conversation: {
      id: "conv-1",
      senderId: "9360590e-cf96",
      senderName: null,
      account: { type: "WEBSITE_WIDGET", name: "lumiskincare.vn" },
    },
  }),
}));
vi.mock("@/hooks/api/customer-marketing", () => ({
  useCustomerMarketing: () => ({ marketing: undefined }),
}));

// --- Mock the API hooks at module level so the component never touches network ---

const updateMutate = vi.fn();

const featureFlags = vi.hoisted(() => ({
  orders: true,
  customerSources: true,
}));
vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({
    flags: featureFlags,
    isLoading: false,
    isError: false,
  }),
}));

// Purchases have their own test (components/purchases-section).
vi.mock("./components/purchases-section", () => ({
  PurchasesSection: () => "purchases-section",
}));
const pendingPurchases = vi.hoisted(() => ({ count: 0 }));
vi.mock("@/hooks/api/orders", () => ({
  useOrders: () => pendingPurchases,
}));

vi.mock("@/hooks/api/customers", () => ({
  useExportCustomer: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useEraseCustomer: vi.fn(() => ({ mutateAsync: vi.fn(), isPending: false })),
  useCustomer: vi.fn(),
  useUpdateCustomer: vi.fn(() => ({ mutate: updateMutate, isPending: false })),
}));

// The Tiếp thị block has its own tests.
vi.mock("./components/marketing-section", () => ({
  MarketingSection: () => null,
}));

// Folded sections have their own tests; stubs show when they mount.
vi.mock("./components/conversations-section", () => ({
  ConversationsSection: () => "conversations-section",
}));
vi.mock("./components/timezone-section", () => ({
  TimezoneSection: () => "timezone-section",
}));
vi.mock("@/hooks/api/followups", () => ({
  useConversationFollowups: vi.fn(() => ({ followups: [] })),
}));
vi.mock("./components/followups-section", () => ({
  FollowupsSection: () => "followups-section",
}));

vi.mock("@/hooks/api/contact-points", () => ({
  useContactPointsByCustomer: vi.fn(),
}));

// #175 added tag chips + unmerge action to the panel — stub the hooks so this
// render-focused test stays scoped to the editable-form behavior.
vi.mock("@/hooks/api/customer-facts", () => ({
  useCustomerFacts: () => ({ facts: [], isLoading: false, isError: false }),
  useCreateCustomerFact: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateCustomerFact: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteCustomerFact: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/api/customer-tag-assignments", () => ({
  useCustomerTagAssignments: () => ({ assignments: [], isLoading: false }),
  useApplyCustomerTag: () => ({
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useRemoveCustomerTag: () => ({
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@/hooks/api/customer-tags", () => ({
  useCustomerTagList: () => ({ tags: [], isLoading: false }),
  useCreateCustomerTag: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/api/customer-merge-suggestions", () => ({
  useUnmergeCustomer: () => ({ mutate: vi.fn(), isPending: false }),
}));

// The pending-pair notice has its own test.
vi.mock("./components/merge-notice", () => ({ MergeNotice: () => null }));

// react-i18next — return the key as the translated string so we can assert on labels.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

// Medusa UI's toast posts to a portal that needs a root; stub to no-op.
vi.mock("@medusajs/ui", async () => {
  const actual =
    await vi.importActual<typeof import("@medusajs/ui")>("@medusajs/ui");

  return {
    ...actual,
    toast: { success: vi.fn(), error: vi.fn(), promise: vi.fn() },
  };
});

// Avoid loading the SVG-by-URL icon component (jsdom doesn't load assets).
vi.mock("@/components/platform-icon/platform-icon", () => ({
  PlatformIcon: ({ type }: { type: string | null | undefined }) => (
    <span data-testid="platform-icon">{type ?? ""}</span>
  ),
}));

import { useContactPointsByCustomer } from "@/hooks/api/contact-points";
import { useCustomer, useUpdateCustomer } from "@/hooks/api/customers";
import { useConversationFollowups } from "@/hooks/api/followups";
import { CustomerSidePanel } from "./customer-side-panel";

const useCustomerMock = vi.mocked(useCustomer);
const useUpdateCustomerMock = vi.mocked(useUpdateCustomer);
const useContactPointsMock = vi.mocked(useContactPointsByCustomer);
const useConversationFollowupsMock = vi.mocked(useConversationFollowups);
type UseConversationFollowupsReturn = ReturnType<
  typeof useConversationFollowups
>;

// The hooks return TanStack-Query state shapes; the panel only reads a few
// known fields. Aliasing the real return types lets us stub the subset we
// care about without `any` and without re-implementing every Query/Mutation
// field.
type UseCustomerReturn = ReturnType<typeof useCustomer>;

type UseUpdateCustomerReturn = ReturnType<typeof useUpdateCustomer>;

type UseContactPointsReturn = ReturnType<typeof useContactPointsByCustomer>;

const customerFixture = {
  id: "cust-1",
  name: "Alice Nguyen",
  phone: "+84 909 111 222",
  email: "alice@example.com",
  language: "vi",
  notes: "VIP customer",
  createdAt: "2026-06-15T00:00:00Z",
};

beforeEach(() => {
  // Folded sections remember what was opened; start every test folded.
  localStorage.clear();
  useConversationFollowupsMock.mockReturnValue({
    followups: [],
  } as unknown as UseConversationFollowupsReturn);
  updateMutate.mockReset();
  updateMutate.mockResolvedValue(customerFixture);
  useUpdateCustomerMock.mockReturnValue({
    mutate: updateMutate,
    isPending: false,
  } as unknown as UseUpdateCustomerReturn);
});

afterEach(() => {
  vi.clearAllMocks();
  featureFlags.orders = true;
});

const Providers = ({ children }: { children: ReactNode }) => (
  <TooltipProvider>
    <MemoryRouter>{children}</MemoryRouter>
  </TooltipProvider>
);

describe("CustomerSidePanel", () => {
  it("still shows the panel, with empty states, for a chat with no customer yet", () => {
    useCustomerMock.mockReturnValue({
      customer: undefined,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    render(<CustomerSidePanel customerId={null} conversationId="conv-1" />, {
      wrapper: Providers,
    });

    expect(
      screen.getByText("conversations.customer.panel.details"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("conversations.customer.panel.tags.title"),
    ).toBeInTheDocument();
    // The channel they wrote on comes from the conversation itself.
    expect(screen.getByText("widget.visitorName")).toBeInTheDocument();
    expect(screen.getByText(/lumiskincare\.vn/)).toBeInTheDocument();
    // Things that need a profile are not offered.
    expect(
      screen.queryByRole("button", { name: "actions.edit" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "customers.detail.open" }),
    ).not.toBeInTheDocument();
    // The ⋯ menu holds erase, so it must not act on a customer that does not exist.
    expect(
      screen.queryByRole("button", {
        name: "conversations.customer.panel.actions.more",
      }),
    ).not.toBeInTheDocument();
    // What belongs to the conversation still works.
    expect(screen.getByText("timezone-section")).toBeInTheDocument();
  });

  it("folds Lần mua like the reminders, only while the orders flag is on", async () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    const { unmount } = render(
      <CustomerSidePanel customerId="cust-1" conversationId="conv-1" />,
      { wrapper: Providers },
    );
    const header = await screen.findByRole("button", {
      name: "purchases.title",
    });
    expect(screen.queryByText("purchases-section")).not.toBeInTheDocument();
    fireEvent.click(header);
    expect(await screen.findByText("purchases-section")).toBeInTheDocument();
    unmount();

    featureFlags.orders = false;
    render(<CustomerSidePanel customerId="cust-1" conversationId="conv-1" />, {
      wrapper: Providers,
    });
    await screen.findByText("Alice Nguyen");
    expect(
      screen.queryByRole("button", { name: "purchases.title" }),
    ).not.toBeInTheDocument();
  });

  it("opens Lần mua with a count while a maybe purchase waits", async () => {
    pendingPurchases.count = 1;
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    render(<CustomerSidePanel customerId="cust-1" conversationId="conv-1" />, {
      wrapper: Providers,
    });

    expect(
      await screen.findByRole("button", { name: "purchases.title 1" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("purchases-section")).toBeInTheDocument();
    pendingPurchases.count = 0;
  });

  it("shows the customer's details as text, with the form one click away", async () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    const user = userEvent.setup();
    render(<CustomerSidePanel customerId="cust-1" />, {
      wrapper: Providers,
    });

    // Read-only by default: no inputs competing with the chat.
    expect(await screen.findByText("Alice Nguyen")).toBeInTheDocument();
    expect(screen.getByText("+84 909 111 222")).toBeInTheDocument();
    expect(screen.getByText("VIP customer")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Alice Nguyen")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "actions.edit" }));
    expect(await screen.findByDisplayValue("Alice Nguyen")).toBeInTheDocument();
  });

  it("marks an empty detail as not set", async () => {
    useCustomerMock.mockReturnValue({
      customer: { ...customerFixture, email: null },
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    render(<CustomerSidePanel customerId="cust-1" />, {
      wrapper: Providers,
    });

    expect(await screen.findByText("general.notSet")).toBeInTheDocument();
  });

  it("folds other conversations and reminders until opened", async () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    const user = userEvent.setup();
    render(<CustomerSidePanel customerId="cust-1" conversationId="conv-1" />, {
      wrapper: Providers,
    });

    expect(screen.queryByText("conversations-section")).not.toBeInTheDocument();
    expect(screen.getByText("timezone-section")).toBeInTheDocument();
    expect(screen.queryByText("followups-section")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "conversations.customer.panel.followups.title",
      }),
    );
    expect(screen.getByText("followups-section")).toBeInTheDocument();
  });

  it("opens reminders by itself and counts them while some are pending", () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);
    useConversationFollowupsMock.mockReturnValue({
      followups: [{ followupId: "f-1" }, { followupId: "f-2" }],
    } as unknown as UseConversationFollowupsReturn);

    render(<CustomerSidePanel customerId="cust-1" conversationId="conv-1" />, {
      wrapper: Providers,
    });

    expect(screen.getByText("followups-section")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "conversations.customer.panel.followups.title 2",
      }),
    ).toBeInTheDocument();
  });

  it("keeps a reminder's auto-open out of the remembered sections", async () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);
    useConversationFollowupsMock.mockReturnValue({
      followups: [{ followupId: "f-1" }],
    } as unknown as UseConversationFollowupsReturn);

    const user = userEvent.setup();
    render(<CustomerSidePanel customerId="cust-1" conversationId="conv-1" />, {
      wrapper: Providers,
    });
    await user.click(
      screen.getByRole("button", {
        name: "conversations.customer.panel.conversations.title",
      }),
    );

    expect(
      JSON.parse(
        localStorage.getItem("conversations.customerPanel.openSections") ??
          "[]",
      ),
    ).toEqual(["conversations"]);
    expect(screen.getByText("followups-section")).toBeInTheDocument();
  });

  it("keeps a folded reminder folded when a maybe purchase turns up", async () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);
    useConversationFollowupsMock.mockReturnValue({
      followups: [{ followupId: "f-1" }],
    } as unknown as UseConversationFollowupsReturn);

    const user = userEvent.setup();
    const { rerender } = render(
      <CustomerSidePanel customerId="cust-1" conversationId="conv-1" />,
      { wrapper: Providers },
    );
    await user.click(
      screen.getByRole("button", {
        name: "conversations.customer.panel.followups.title 1",
      }),
    );
    expect(screen.queryByText("followups-section")).not.toBeInTheDocument();

    pendingPurchases.count = 1;
    rerender(<CustomerSidePanel customerId="cust-1" conversationId="conv-1" />);

    expect(await screen.findByText("purchases-section")).toBeInTheDocument();
    expect(screen.queryByText("followups-section")).not.toBeInTheDocument();
    pendingPurchases.count = 0;
  });

  it("folds Lần mua that was remembered open while a maybe purchase waits", async () => {
    localStorage.setItem(
      "conversations.customerPanel.openSections",
      JSON.stringify(["purchases"]),
    );
    pendingPurchases.count = 1;
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    const user = userEvent.setup();
    render(<CustomerSidePanel customerId="cust-1" conversationId="conv-1" />, {
      wrapper: Providers,
    });
    expect(await screen.findByText("purchases-section")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "purchases.title 1" }));

    expect(screen.queryByText("purchases-section")).not.toBeInTheDocument();
    pendingPurchases.count = 0;
  });

  it("opens reminders when the operator asks to see one", () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    const { rerender } = render(
      <CustomerSidePanel customerId="cust-1" conversationId="conv-1" />,
      { wrapper: Providers },
    );
    expect(screen.queryByText("followups-section")).not.toBeInTheDocument();

    rerender(
      <CustomerSidePanel
        customerId="cust-1"
        conversationId="conv-1"
        focusFollowup={{ followupId: "f-1", at: 1 }}
      />,
    );
    expect(screen.getByText("followups-section")).toBeInTheDocument();
  });

  it("submitting an edited name + email calls useUpdateCustomer's mutate with the new values", async () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    const user = userEvent.setup();
    render(<CustomerSidePanel customerId="cust-1" />, {
      wrapper: Providers,
    });

    await user.click(
      await screen.findByRole("button", { name: "actions.edit" }),
    );
    const nameInput = await screen.findByDisplayValue("Alice Nguyen");
    const emailInput = await screen.findByDisplayValue("alice@example.com");

    await user.clear(nameInput);
    await user.type(nameInput, "Bob Tran");
    await user.clear(emailInput);
    await user.type(emailInput, "bob@example.com");

    // Find the Save button by its translation key (mocked t returns the key).
    // #172 review: the panel reuses the shared `actions.save` key now.
    const saveButton = screen.getByRole("button", {
      name: "actions.save",
    });

    await user.click(saveButton);

    // The mutation must be called with a patch object including the new fields.
    expect(updateMutate).toHaveBeenCalledTimes(1);
    const patch = updateMutate.mock.calls[0][0];
    expect(patch.name).toBe("Bob Tran");
    expect(patch.email).toBe("bob@example.com");
  });

  it("renders one row per contact point with the platform identifier visible", () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [
        {
          id: "cp-1",
          platform: "FACEBOOK_PAGE",
          externalSenderId: "fb-100",
          displaySenderName: "Alice FB",
          createdAt: "2026-06-15T00:00:00Z",
        },
        {
          id: "cp-2",
          platform: "ZALO_PAGE",
          externalSenderId: "zalo-200",
          displaySenderName: null,
          createdAt: "2026-06-15T00:00:00Z",
        },
      ],
    } as unknown as UseContactPointsReturn);

    render(<CustomerSidePanel customerId="cust-1" />, {
      wrapper: Providers,
    });

    // One PlatformIcon per contact point, each with the platform passed through.
    const icons = screen.getAllByTestId("platform-icon");
    expect(icons).toHaveLength(2);
    expect(icons[0]).toHaveTextContent("FACEBOOK_PAGE");
    expect(icons[1]).toHaveTextContent("ZALO_PAGE");

    // Display name when present, externalSenderId as fallback.
    expect(screen.getByText("Alice FB")).toBeInTheDocument();
    expect(screen.getByText("zalo-200")).toBeInTheDocument();
  });

  it("renders the empty-state message when the customer has no contact points", () => {
    useCustomerMock.mockReturnValue({
      customer: customerFixture,
      isLoading: false,
    } as unknown as UseCustomerReturn);
    useContactPointsMock.mockReturnValue({
      contactPoints: [],
    } as unknown as UseContactPointsReturn);

    render(<CustomerSidePanel customerId="cust-1" />, {
      wrapper: Providers,
    });

    expect(
      screen.getByText("conversations.customer.panel.contactPoints.empty"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("conversations.customer.panel.contactPoints.emptyHint"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("platform-icon")).not.toBeInTheDocument();
  });
});
