import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConversationList } from "./conversation-list";

const state = vi.hoisted(() => ({
  marketing: false,
  canReadCustomers: true,
  count: 0,
  search: "",
  useInfiniteConversations: vi.fn(),
}));
vi.mock("@/hooks/api/conversations", () => ({
  usePausedConversationsCount: () => 0,
  useInfiniteConversations: (query: unknown) => {
    state.useInfiniteConversations(query);
    return {
      conversations: [],
      refetch: vi.fn(),
      isRefetching: false,
      isLoading: false,
      isError: false,
      fetchNextPage: vi.fn(),
      hasNextPage: false,
      isFetchingNextPage: false,
      collapseToNewestPage: vi.fn(),
      count: state.count,
    };
  },
}));
vi.mock("@/hooks/api/feature-flags", () => ({
  useFeatureFlags: () => ({
    flags: {
      customerSources: false,
      marketing: state.marketing,
    },
  }),
}));
vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      action === "read" && subject === "CUSTOMER" && state.canReadCustomers,
  }),
}));
vi.mock("@/hooks/api/chatbot", () => ({
  useChatbots: () => ({ chatbots: [] }),
}));
vi.mock("../conversation-filters/use-filter-options", () => ({
  useFilterOptions: () => ({
    quick: [
      { id: "waiting", label: "Chờ bạn", count: 6 },
      { id: "pendingOrder", label: "Đơn chờ chốt", count: 3 },
    ],
    channels: [
      { source: { kind: "account", id: "oa" }, label: "Lumi OA", count: 1 },
    ],
    agents: [],
  }),
}));
vi.mock("../conversation-filters/phone-filters", () => ({
  PhoneFilters: () => null,
}));
vi.mock("@/hooks/api/customer-merge-suggestions", () => ({
  usePendingMergeCustomerIds: () => ({ customerIds: new Set() }),
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "lumi" } }),
}));
vi.mock("./conversation-list-filters", () => ({
  CONVERSATION_FILTER_PREFIX: "conv",
  ConversationListFilters: () => null,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const SearchSpy = () => {
  state.search = useLocation().search;
  return null;
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <ConversationList />
      <SearchSpy />
    </MemoryRouter>,
  );

const lastQuery = () => state.useInfiniteConversations.mock.calls.at(-1)?.[0];

describe("ConversationList filters", () => {
  beforeEach(() => {
    state.marketing = false;
    state.canReadCustomers = true;
    state.count = 0;
    state.useInfiniteConversations.mockClear();
    localStorage.clear();
  });

  it("sends the picked tags", () => {
    renderAt("/lumi/conversations?conv_tag=tag-1,tag-2");
    expect(lastQuery()).toMatchObject({ tag: "tag-1,tag-2" });
  });

  it("sends the stage while Marketing is on", () => {
    state.marketing = true;
    renderAt("/lumi/conversations?conv_stage=ASKED_PRICE");
    expect(lastQuery()).toMatchObject({ stage: "ASKED_PRICE" });
  });

  it("drops a stage in the URL while Marketing is off", () => {
    renderAt("/lumi/conversations?conv_stage=ASKED_PRICE");
    expect(lastQuery().stage).toBeUndefined();
  });

  it("lists only the conversations waiting for a person under Chờ bạn", () => {
    renderAt("/lumi/conversations?conv_waiting=1");
    expect(lastQuery()).toMatchObject({ botEnabled: false });
  });

  it("lists every conversation without Chờ bạn", () => {
    renderAt("/lumi/conversations");
    expect(lastQuery().botEnabled).toBeUndefined();
  });

  it("sends Đơn chờ chốt and Thiếu kiến thức", () => {
    renderAt("/lumi/conversations?conv_pendingOrder=1&conv_openGap=1");
    expect(lastQuery()).toMatchObject({ pendingOrder: true, openGap: true });
  });

  it("names the list after the picked Lọc nhanh, with how many it holds", () => {
    state.count = 6;
    renderAt("/lumi/conversations?conv_waiting=1");
    expect(screen.getByText("Chờ bạn")).toBeInTheDocument();
    expect(screen.getByText("6")).toBeInTheDocument();
  });

  it("is Hội thoại with no Lọc nhanh picked", () => {
    renderAt("/lumi/conversations");
    expect(screen.getByText("conversations.title")).toBeInTheDocument();
  });

  it("keeps the picked channel in sight while the second column is folded", async () => {
    const user = userEvent.setup();
    renderAt("/lumi/conversations?conv_account=oa");
    expect(screen.queryByText("Lumi OA")).toBeNull();

    await user.click(
      screen.getByRole("button", { name: "conversations.list.column.hide" }),
    );
    expect(screen.getByText("Lumi OA")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: "conversations.list.column.clearSource",
      }),
    );
    expect(state.search).not.toContain("conv_account");
  });

  it("drops tag and stage for a role that cannot read customers", () => {
    state.marketing = true;
    state.canReadCustomers = false;
    renderAt("/lumi/conversations?conv_tag=tag-1&conv_stage=ASKED_PRICE");
    expect(lastQuery().tag).toBeUndefined();
    expect(lastQuery().stage).toBeUndefined();
  });
});
