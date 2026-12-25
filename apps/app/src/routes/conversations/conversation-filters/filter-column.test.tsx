import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FilterColumn } from "./filter-column";
import { PhoneFilters } from "./phone-filters";

const state = vi.hoisted(() => ({
  abilities: ["read ORDER", "read KNOWLEDGE_BASE"],
  ordersEnabled: true,
  chatbots: [] as { id: string; name: string }[],
  search: "",
}));

vi.mock("@repo/auth", () => ({
  useAbility: () => ({
    can: (action: string, subject: string) =>
      state.abilities.includes(`${action} ${subject}`),
  }),
}));
vi.mock("@/hooks/api/workspace", () => ({
  useWorkspace: () => ({ workspace: { slug: "lumi" } }),
}));
vi.mock("@/hooks/api/orders", () => ({
  useOrderSettings: () => ({ enabled: state.ordersEnabled }),
}));
vi.mock("@/hooks/api/followups", () => ({
  useFollowups: () => ({ count: 2 }),
}));
vi.mock("@/hooks/api/conversations", () => ({
  useConversationCounts: () => ({
    data: {
      waiting: 6,
      pendingOrder: 3,
      openGap: 1,
      accounts: [{ id: "fb", waiting: 4 }],
      chatbots: [{ id: "b1", waiting: 5 }],
    },
  }),
}));
vi.mock("@/hooks/api/accounts", () => ({
  useAccounts: () => ({
    accounts: [
      { id: "fb", name: "Lumi Coffee", type: "FACEBOOK", status: "ACTIVE" },
      { id: "oa", name: "Lumi OA", type: "ZALO_OA", status: "BLOCKED" },
      // Turned off: the Kênh page shows it as off, not as failing.
      {
        id: "ig",
        name: "Lumi IG",
        type: "INSTAGRAM",
        status: "INACTIVE",
        sendFailingSince: "2026-12-22T13:30:00.000Z",
      },
    ],
  }),
}));
vi.mock("@/hooks/api/chatbot", () => ({
  useChatbots: () => ({ chatbots: state.chatbots }),
}));

const SearchSpy = () => {
  state.search = useLocation().search;
  return null;
};

const renderAt = (ui: React.ReactNode, search = "") =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={[`/lumi/conversations${search}`]}>
        {ui}
        <SearchSpy />
      </MemoryRouter>
    </TooltipProvider>,
  );

const group = (name: string) => screen.getByRole("group", { name });

describe("FilterColumn", () => {
  beforeEach(() => {
    state.abilities = ["read ORDER", "read KNOWLEDGE_BASE"];
    state.ordersEnabled = true;
    state.chatbots = [];
  });

  it("lists the jobs with their counts, then every channel", () => {
    renderAt(<FilterColumn />);

    const quick = within(group("Quick filters")).getAllByRole("button");
    expect(quick.map((item) => item.textContent)).toEqual([
      "All conversations",
      "Waiting for you6",
      "Orders to confirm3",
      "Missing knowledge1",
      "Resolved",
    ]);
    const channels = within(group("Channels")).getAllByRole("button");
    expect(channels.map((item) => item.textContent)).toEqual([
      "All channels",
      "Lumi Coffee4",
      "Lumi OABlocked",
      "Lumi IG",
    ]);
    expect(screen.getByRole("link", { name: /follow-ups/i })).toHaveAttribute(
      "href",
      "/lumi/followups",
    );
  });

  it("hides the jobs the member cannot open, and orders while they are off", () => {
    state.abilities = [];
    renderAt(<FilterColumn />);

    expect(
      within(group("Quick filters"))
        .getAllByRole("button")
        .map((item) => item.textContent),
    ).toEqual(["All conversations", "Waiting for you6", "Resolved"]);
  });

  it("shows agents only when the shop has 2 or more", () => {
    state.chatbots = [{ id: "b1", name: "Lumi bán hàng" }];
    const { unmount } = renderAt(<FilterColumn />);
    expect(screen.queryByRole("group", { name: "Agents" })).toBeNull();
    unmount();

    state.chatbots = [
      { id: "b1", name: "Lumi bán hàng" },
      { id: "b2", name: "Lumi Instagram" },
    ];
    renderAt(<FilterColumn />);
    expect(within(group("Agents")).getByText("5")).toBeInTheDocument();
  });

  it("picks one item and clears it on a second tap", async () => {
    const user = userEvent.setup();
    renderAt(<FilterColumn />, "?conv_waiting=1");

    const orders = screen.getByRole("button", { name: /orders to confirm/i });
    await user.click(orders);
    expect(orders).toHaveAttribute("aria-pressed", "true");
    expect(state.search).toBe("?conv_pendingOrder=1");

    await user.click(orders);
    expect(state.search).toBe("");

    const channel = screen.getByRole("button", { name: /lumi coffee/i });
    await user.click(channel);
    expect(state.search).toBe("?conv_account=fb");
  });
});

describe("FilterColumn All items", () => {
  beforeEach(() => {
    state.abilities = ["read ORDER", "read KNOWLEDGE_BASE"];
    state.ordersEnabled = true;
    state.chatbots = [
      { id: "b1", name: "Lumi bán hàng" },
      { id: "b2", name: "Lumi Instagram" },
    ];
  });

  const pressedIn = (groupName: string, name: string) =>
    within(group(groupName))
      .getByRole("button", { name })
      .getAttribute("aria-pressed");

  it("shows each All as picked while nothing in its section is", () => {
    renderAt(<FilterColumn />, "?conv_waiting=1");
    expect(pressedIn("Quick filters", "All conversations")).toBe("false");
    expect(pressedIn("Channels", "All channels")).toBe("true");
    expect(pressedIn("Agents", "All agents")).toBe("true");
  });

  it("clears only its own section", async () => {
    const user = userEvent.setup();
    renderAt(<FilterColumn />, "?conv_waiting=1&conv_account=fb&conv_tag=t1");

    await user.click(
      within(group("Channels")).getByRole("button", { name: "All channels" }),
    );
    expect(state.search).toBe("?conv_waiting=1&conv_tag=t1");

    await user.click(
      within(group("Quick filters")).getByRole("button", {
        name: "All conversations",
      }),
    );
    expect(state.search).toBe("?conv_tag=t1");
  });

  it("keeps All picked on a second tap", async () => {
    const user = userEvent.setup();
    renderAt(<FilterColumn />);
    await user.click(
      within(group("Agents")).getByRole("button", { name: "All agents" }),
    );
    expect(state.search).toBe("");
    expect(pressedIn("Agents", "All agents")).toBe("true");
  });
});

describe("FilterColumn picks in the URL", () => {
  beforeEach(() => {
    state.abilities = ["read ORDER", "read KNOWLEDGE_BASE"];
    state.ordersEnabled = true;
    state.chatbots = [];
  });

  const pressed = (name: RegExp) =>
    screen.getByRole("button", { name }).getAttribute("aria-pressed");

  it("opens on Chờ bạn from the link Hôm nay gives", () => {
    renderAt(<FilterColumn />, "?conv_waiting=1");
    expect(pressed(/waiting for you/i)).toBe("true");
  });

  it("reads Đã xử lý from the status filter, and clears it on a second tap", async () => {
    const user = userEvent.setup();
    renderAt(<FilterColumn />, "?conv_status=RESOLVED&conv_tag=t1");
    expect(pressed(/resolved/i)).toBe("true");

    await user.click(screen.getByRole("button", { name: /resolved/i }));
    expect(state.search).toBe("?conv_tag=t1");
  });

  it("keeps an open status filter when a job is picked", async () => {
    const user = userEvent.setup();
    renderAt(<FilterColumn />, "?conv_status=OPEN");

    await user.click(
      screen.getByRole("button", { name: /missing knowledge/i }),
    );
    expect(state.search).toBe("?conv_status=OPEN&conv_openGap=1");
  });

  it("picks a channel or an agent, never both", async () => {
    const user = userEvent.setup();
    state.chatbots = [
      { id: "b1", name: "Lumi bán hàng" },
      { id: "b2", name: "Lumi Instagram" },
    ];
    renderAt(<FilterColumn />, "?conv_chatbot=b1");

    await user.click(screen.getByRole("button", { name: /lumi coffee/i }));
    expect(state.search).toBe("?conv_account=fb");
  });
});

describe("PhoneFilters", () => {
  beforeEach(() => {
    // Vaul drags the sheet with pointer capture, which jsdom lacks.
    window.HTMLElement.prototype.setPointerCapture = vi.fn();
  });

  it("offers the same jobs as chips, and channels in the Chọn kênh sheet", async () => {
    const user = userEvent.setup();
    renderAt(<PhoneFilters />);

    await user.click(screen.getByRole("button", { name: /waiting for you/i }));
    expect(state.search).toBe("?conv_waiting=1");

    await user.click(screen.getByRole("button", { name: "Channels" }));
    const sheet = await screen.findByRole("dialog", { name: "Pick a channel" });
    await user.click(within(sheet).getByRole("button", { name: /lumi oa/i }));

    expect(state.search).toBe("?conv_waiting=1&conv_account=oa");
    expect(screen.getByRole("button", { name: "Lumi OA" })).toHaveAttribute(
      "aria-haspopup",
      "dialog",
    );
  });

  it("offers All first: a chip for the jobs and a row for the channels", async () => {
    const user = userEvent.setup();
    renderAt(<PhoneFilters />, "?conv_openGap=1&conv_account=oa");

    const all = screen.getByRole("button", { name: "All conversations" });
    expect(all).toHaveAttribute("aria-pressed", "false");
    await user.click(all);
    expect(state.search).toBe("?conv_account=oa");
    expect(all).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Lumi OA" }));
    const sheet = await screen.findByRole("dialog", { name: "Pick a channel" });
    await user.click(
      within(sheet).getByRole("button", { name: "All channels" }),
    );
    expect(state.search).toBe("");
  });

  it("shows a picked agent by its face, not by the channel logos", () => {
    state.chatbots = [
      { id: "b1", name: "Lumi bán hàng" },
      { id: "b2", name: "Lumi Instagram" },
    ];
    renderAt(<PhoneFilters />, "?conv_chatbot=b2");

    const pill = screen.getByRole("button", { name: "Lumi Instagram" });
    expect(pill.querySelector("img")).toBeNull();
  });
});
