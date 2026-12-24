import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen, within } from "@testing-library/react";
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

const state = vi.hoisted(() => ({ queries: [] as Record<string, unknown>[] }));

vi.mock("@/hooks/api", () => ({ useMe: () => ({ user: { id: "me" } }) }));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
vi.mock("@/hooks/api/workspace-member", () => ({
  useWorkspaceMembers: () => ({
    members: [
      { id: "m1", user: { id: "me", name: "admin", email: "a@x.vn" } },
      { id: "m2", user: { id: "u2", name: "Lan Phương", email: "l@x.vn" } },
    ],
  }),
}));

const row = (id: string, createdAt: string, by: unknown = null) => ({
  id,
  subject: "CONVERSATION",
  action: "conversation_handoff",
  metadata: { id: "c1", name: "Chị Thảo" },
  by,
  createdAt,
});

vi.mock("@/hooks/api/workspace-activities", () => ({
  useWorkspaceActivities: (query: Record<string, unknown>) => {
    state.queries.push(query);
    return {
      activities: [
        row("a1", "2026-12-23T13:42:00"),
        row("a2", "2026-12-23T09:30:00", { id: "me", name: "admin" }),
        row("a3", "2026-12-22T17:48:00", { id: "u2", name: "Lan Phương" }),
        row("a4", "2026-12-21T16:30:00"),
      ],
      hasNextPage: false,
      isError: false,
    };
  },
}));

import { ActivityListTable } from "./activity-list-table";

const renderIt = (url = "/lumi/activities") =>
  render(
    <TooltipProvider>
      <MemoryRouter initialEntries={[url]}>
        <ActivityListTable />
      </MemoryRouter>
    </TooltipProvider>,
  );

describe("ActivityListTable", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-23T15:00:00"));
  });
  afterAll(() => vi.useRealTimers());
  beforeEach(() => {
    state.queries = [];
  });

  it("groups the log by day and keeps only the time on each row", () => {
    renderIt();

    const today = within(screen.getByTestId("day-2026-12-23"));
    expect(today.getByText("Today")).toBeInTheDocument();
    expect(today.getByText("13:42")).toBeInTheDocument();
    expect(today.getByText("09:30")).toBeInTheDocument();

    const yesterday = within(screen.getByTestId("day-2026-12-22"));
    expect(yesterday.getByText("Yesterday")).toBeInTheDocument();
    expect(yesterday.getByText("17:48")).toBeInTheDocument();

    expect(
      within(screen.getByTestId("day-2026-12-21")).getByText("Monday, 21 Dec"),
    ).toBeInTheDocument();
  });

  it("offers Thêm bộ lọc for who did it and what kind", () => {
    renderIt();
    expect(
      screen.getByRole("button", { name: /add filter/i }),
    ).toBeInTheDocument();
  });

  it("asks for the bot's rows and widens Kiến thức to both subjects", () => {
    renderIt("/lumi/activities?by=bot&subject=KNOWLEDGE_BASE,TOOL");

    expect(state.queries.at(-1)).toMatchObject({
      by: "bot",
      subject: "KNOWLEDGE_BASE,RAG,TOOL",
    });
  });
});
