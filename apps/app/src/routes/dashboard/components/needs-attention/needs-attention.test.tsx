import "@/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NeedsAttention } from "./needs-attention";

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const state = {
  waiting: 0,
  counts: {
    accountsNeedingAttention: 0,
    toolsNeedingAttention: 0,
    recentPriceAsks: 0,
    knowledgeGaps: 0,
    pendingOrders: 0,
  },
  waitingRows: [] as Record<string, unknown>[],
  accounts: [] as Record<string, unknown>[],
  tools: [] as Record<string, unknown>[],
  gaps: [] as Record<string, unknown>[],
  accountsLoading: false,
  accountsError: false,
};
const denied = new Set<string>();

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "w" }),
}));
// The counts' own queries only say whether they are still loading: idle here.
const idle = vi.hoisted(() => (key: string) => () => ({
  queryKey: [key],
  enabled: false,
}));

vi.mock("@/hooks/api/conversations", () => ({
  pausedCountQueryOptions: idle("paused-count"),
  usePausedConversationsCount: () => state.waiting,
  useWaitingConversations: () => ({ data: state.waitingRows }),
}));
vi.mock("@/components/common/customer-avatar", () => ({
  CustomerAvatar: (p: { photo?: string | null; seed?: string | null }) => (
    <span
      data-testid="customer-avatar"
      data-photo={p.photo ?? ""}
      data-seed={p.seed ?? ""}
    />
  ),
}));
vi.mock("@/hooks/api/nav-counts", () => ({
  navCountsQueryOptions: idle("nav-counts"),
  useNavCounts: () => ({ pendingSuggestions: 0, ...state.counts }),
}));
vi.mock("@/hooks/api/accounts", () => ({
  useAccounts: () => ({
    accounts:
      state.accountsLoading || state.accountsError ? undefined : state.accounts,
    isLoading: state.accountsLoading,
    isError: state.accountsError,
  }),
}));
vi.mock("@/hooks/api/tools", () => ({
  useListTools: () => ({ tools: state.tools }),
  useToolLogo: () => ({ logo: undefined, isLoading: false }),
}));
vi.mock("@/hooks/api/knowledge-gaps", () => ({
  useKnowledgeGaps: () => ({ data: state.gaps }),
}));
vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      !denied.has(`${action} ${subject}`),
  }),
}));

const renderSection = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <NeedsAttention />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const tile = (title: string) =>
  screen.getByRole("heading", { name: title }).closest("section")!;

const failingZalo = {
  id: "a1",
  name: "Lumi Coffee OA",
  type: "ZALO_PAGE",
  status: "ACTIVE",
  sendFailingSince: minutesAgo(90),
};
const expiredSheet = {
  id: "t1",
  displayName: "Google Sheets đơn hàng",
  name: "sheets",
  status: "EXPIRED",
};

describe("NeedsAttention (Cần bạn xử lý)", () => {
  beforeEach(() => {
    state.waiting = 0;
    state.counts = {
      accountsNeedingAttention: 0,
      toolsNeedingAttention: 0,
      recentPriceAsks: 0,
      knowledgeGaps: 0,
      pendingOrders: 0,
    };
    state.waitingRows = [];
    state.accounts = [];
    state.tools = [];
    state.gaps = [];
    state.accountsLoading = false;
    state.accountsError = false;
    denied.clear();
  });

  it("is hidden when nothing needs the owner", () => {
    const { container } = renderSection();
    expect(container.innerHTML).toBe("");
  });

  it("shows one tile per kind of work, at most four, most urgent first", () => {
    state.waiting = 6;
    Object.assign(state.counts, {
      accountsNeedingAttention: 1,
      pendingOrders: 3,
      knowledgeGaps: 2,
      recentPriceAsks: 4,
    });
    renderSection();

    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual([
      "Connection problems",
      "Customers waiting for you",
      "Orders to confirm",
      "Missing knowledge",
    ]);
    expect(screen.getByText("4 tasks")).toBeTruthy();
  });

  it("brings in the price asks when there is room", () => {
    state.counts.recentPriceAsks = 4;
    renderSection();

    expect(
      screen.getByText("In the last 24h, 4 customers asked for a price"),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "View customers" }).getAttribute("href"),
    ).toBe("/w/customers?stage=ASKED_PRICE");
  });

  it("merges broken channels and tools, each row with its own fix", () => {
    Object.assign(state.counts, {
      accountsNeedingAttention: 1,
      toolsNeedingAttention: 1,
    });
    state.accounts = [
      failingZalo,
      { id: "a2", name: "Fine", type: "TELEGRAM_BOT", status: "ACTIVE" },
    ];
    state.tools = [expiredSheet];
    renderSection();

    const section = within(tile("Connection problems"));
    expect(section.getByText("2")).toBeTruthy();
    expect(section.getByText("Lumi Coffee OA")).toBeTruthy();
    expect(section.queryByText("Fine")).toBeNull();
    expect(
      section.getByRole("link", { name: "Reconnect" }).getAttribute("href"),
    ).toBe("/w/accounts/a1");
    expect(section.getByText("Sign-in expired")).toBeTruthy();
    expect(
      section.getByRole("link", { name: "Sign in again" }).getAttribute("href"),
    ).toBe("/w/tools/t1");
    expect(section.queryByText(/^See /)).toBeNull();
  });

  it("shows three rows and links to the rest when more are broken", () => {
    state.counts.accountsNeedingAttention = 5;
    state.accounts = [1, 2, 3, 4, 5].map((n) => ({
      ...failingZalo,
      id: `a${n}`,
      name: `Channel ${n}`,
    }));
    renderSection();

    const section = within(tile("Connection problems"));
    expect(section.getAllByRole("link", { name: "Reconnect" })).toHaveLength(3);
    expect(
      section
        .getByRole("link", { name: "See 2 more failing channels" })
        .getAttribute("href"),
    ).toBe("/w/accounts");
  });

  it("links the tools left out to Công cụ, not to Kênh", () => {
    Object.assign(state.counts, {
      accountsNeedingAttention: 3,
      toolsNeedingAttention: 1,
    });
    state.accounts = [1, 2, 3].map((n) => ({
      ...failingZalo,
      id: `a${n}`,
      name: `Channel ${n}`,
    }));
    state.tools = [expiredSheet];
    renderSection();

    const section = within(tile("Connection problems"));
    expect(section.queryByText("Google Sheets đơn hàng")).toBeNull();
    expect(
      section
        .getByRole("link", { name: "See 1 more tool to sign in to" })
        .getAttribute("href"),
    ).toBe("/w/tools");
    expect(section.queryByRole("link", { name: /failing channel/ })).toBeNull();
  });

  it("holds the rows' place while the list loads", () => {
    state.counts.accountsNeedingAttention = 1;
    state.accountsLoading = true;
    renderSection();

    const section = within(tile("Connection problems"));
    expect(section.getByRole("list", { busy: true })).toBeTruthy();
    expect(section.queryByRole("link", { name: /^See / })).toBeNull();
  });

  it("still links to the broken channels when their list fails to load", () => {
    state.counts.accountsNeedingAttention = 2;
    state.accountsError = true;
    renderSection();

    const section = within(tile("Connection problems"));
    expect(
      section
        .getByRole("link", { name: "See 2 more failing channels" })
        .getAttribute("href"),
    ).toBe("/w/accounts");
  });

  it("leaves out channels and tools the member cannot see", () => {
    denied.add("read ACCOUNT");
    Object.assign(state.counts, {
      accountsNeedingAttention: 1,
      toolsNeedingAttention: 1,
    });
    state.accounts = [failingZalo];
    state.tools = [expiredSheet];
    renderSection();

    const section = within(tile("Connection problems"));
    expect(section.getByText("1")).toBeTruthy();
    expect(section.queryByText("Lumi Coffee OA")).toBeNull();
    expect(section.getByText("Google Sheets đơn hàng")).toBeTruthy();
  });

  it("shows who waits longest and how many more are waiting", () => {
    state.waiting = 6;
    state.waitingRows = [
      {
        id: "c1",
        senderId: "1",
        senderName: "Võ Thanh Tâm",
        lastMessageAt: minutesAgo(32),
      },
      {
        id: "c2",
        senderId: "2",
        senderName: "Lan",
        lastMessageAt: minutesAgo(10),
      },
      {
        id: "c3",
        senderId: "3",
        senderName: "Minh",
        lastMessageAt: minutesAgo(5),
      },
    ];
    renderSection();

    const section = within(tile("Customers waiting for you"));
    expect(section.getByText("6")).toBeTruthy();
    expect(section.getByText("+3")).toBeTruthy();
    expect(section.getByText("Longest wait 32 min")).toBeTruthy();
    expect(
      section
        .getByRole("link", { name: "Reply to customers" })
        .getAttribute("href"),
    ).toBe("/w/conversations?conv_waiting=1");
  });

  it("gives each waiting customer their own face", () => {
    state.waiting = 3;
    state.waitingRows = [
      {
        id: "c1",
        senderId: "1",
        customerId: "cust-1",
        lastMessageAt: minutesAgo(32),
      },
      { id: "c2", senderId: "2", lastMessageAt: minutesAgo(10) },
      {
        id: "c3",
        senderId: "3",
        customerId: "cust-3",
        senderAvatar: "https://cdn/p.jpg",
        lastMessageAt: minutesAgo(5),
      },
    ];
    renderSection();

    const faces = within(tile("Customers waiting for you")).getAllByTestId(
      "customer-avatar",
    );
    // Seeded like the inbox: the customer, else the conversation.
    expect(faces.map((f) => f.dataset.seed)).toEqual([
      "cust-1",
      "c2",
      "cust-3",
    ]);
    expect(faces[2].dataset.photo).toBe("https://cdn/p.jpg");
  });

  it("quotes the first question the bot could not answer", () => {
    state.counts.knowledgeGaps = 3;
    state.gaps = [
      { id: "g1", question: "Shop có xuất hóa đơn VAT không?" },
      { id: "g2", question: "Mấy giờ đóng cửa?" },
      { id: "g3", question: "Có giao hàng không?" },
    ];
    renderSection();

    const section = within(tile("Missing knowledge"));
    expect(section.getByText(/Shop có xuất hóa đơn VAT không\?/)).toBeTruthy();
    expect(section.getByText(/and 2 more/)).toBeTruthy();
    expect(
      section.getByRole("link", { name: "Add knowledge" }).getAttribute("href"),
    ).toBe("/w/dashboard/knowledge-gaps");
  });

  it("links pending orders to Đơn hàng, only for members who see orders", () => {
    state.counts.pendingOrders = 3;
    const { unmount } = renderSection();
    expect(
      screen.getByText("3 orders logged by the bot, waiting for you"),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "View orders" }).getAttribute("href"),
    ).toBe("/w/orders");
    unmount();

    denied.add("read ORDER");
    const { container } = renderSection();
    expect(container.innerHTML).toBe("");
  });
});
