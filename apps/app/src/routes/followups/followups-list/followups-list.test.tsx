import i18n from "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const state = vi.hoisted(() => ({
  queries: [] as Record<string, unknown>[],
  agents: 1,
}));

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));

const row = (over: Record<string, unknown>) => ({
  followupId: "f",
  chatbot: { id: "c1", name: "Lumi", avatar: null },
  conversationId: "conv1",
  senderName: "Trần Minh Anh",
  senderAvatar: null,
  channel: "FACEBOOK_PAGE",
  triggerMessageId: null,
  reason: "Hỏi khách đã chọn xong set menu chưa",
  prompt: "",
  status: "SCHEDULED",
  scheduledAt: "2026-12-07T19:06:00",
  firedAt: null,
  outcomeReason: null,
  firesInMinutes: 29,
  ...over,
});

vi.mock("@/hooks/api/followups", () => ({
  useCancelFollowup: () => ({ mutateAsync: vi.fn() }),
  useFollowups: (query: Record<string, unknown>) => {
    state.queries.push(query);
    const counts: Record<string, number> = {
      "SCHEDULED,FAILED": 7,
      COMPLETED: 124,
      "CANCELLED,SKIPPED": 3,
    };
    const followups =
      query.status === "SCHEDULED,FAILED" && query.perPage !== 1
        ? [
            row({ followupId: "f1" }),
            row({
              followupId: "f2",
              senderName: "Lê Quốc Bảo",
              channel: "ZALO_PAGE",
              scheduledAt: "2026-12-08T09:00:00",
              firesInMinutes: 19 * 60,
            }),
          ]
        : [];
    return {
      followups,
      count: counts[query.status as string] ?? 0,
      isLoading: false,
      isError: false,
    };
  },
}));

vi.mock("@/hooks/api/chatbot", () => ({
  useChatbots: () => ({ count: state.agents }),
}));

import { FollowupsList } from "./followups-list";

const renderIt = (url = "/lumi/followups") =>
  render(
    <HelmetProvider>
      <TooltipProvider>
        <MemoryRouter initialEntries={[url]}>
          <FollowupsList />
        </MemoryRouter>
      </TooltipProvider>
    </HelmetProvider>,
  );

describe("FollowupsList", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-07T18:37:00"));
    return i18n.changeLanguage("vi");
  });
  afterAll(() => vi.useRealTimers());
  beforeEach(() => {
    state.queries = [];
    state.agents = 1;
  });

  it("lists only reminders, in tabs with their counts", () => {
    renderIt();

    expect(screen.getByRole("tab", { name: /Sắp gửi\s*7/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Đã gửi\s*124/ })).toBeTruthy();
    // Cancelled and skipped reminders share one tab: neither went out.
    expect(screen.getByRole("tab", { name: /Không gửi\s*3/ })).toBeTruthy();
    expect(screen.queryByText("Đang chờ nhân viên")).toBeNull();
  });

  it("groups what is coming into Hôm nay and Sắp tới, with short times", () => {
    renderIt();

    const today = within(screen.getByTestId("group-today"));
    expect(today.getByText("19:06")).toBeTruthy();
    expect(today.getByText("Trần Minh Anh")).toBeTruthy();
    expect(today.getByText("Facebook")).toBeTruthy();
    expect(today.getByText("sau 29 phút nữa")).toBeTruthy();

    const later = within(screen.getByTestId("group-later"));
    expect(later.getByText("Mai 09:00")).toBeTruthy();
    expect(
      later.getByRole("link", { name: "Mở chat" }).getAttribute("href"),
    ).toBe("/lumi/conversations/conv1");
  });

  it("names the agent only when the shop has two or more", () => {
    renderIt();
    expect(screen.queryByText("Lumi")).toBeNull();

    state.agents = 2;
    renderIt();
    expect(screen.getAllByText("Lumi")).toHaveLength(2);
  });

  it("switches tabs through the link", () => {
    renderIt();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Đã gửi/ }));
    expect(state.queries.at(-1)).toMatchObject({ status: "COMPLETED" });
  });
});
