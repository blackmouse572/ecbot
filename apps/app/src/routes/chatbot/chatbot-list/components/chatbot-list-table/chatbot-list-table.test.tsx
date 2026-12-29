import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import "@/i18n";
import { afterEach, describe, expect, it, vi } from "vitest";

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
type G = typeof globalThis & { ResizeObserver: typeof ResizeObserverMock };
(globalThis as G).ResizeObserver =
  (globalThis as G).ResizeObserver ?? ResizeObserverMock;
if (!HTMLElement.prototype.scroll) {
  HTMLElement.prototype.scroll = () => {};
}

const data = vi.hoisted(() => ({
  empty: false,
  runs: [] as Record<string, unknown>[],
}));

const chatbots = [
  { id: "a", name: "Alpha", status: "active", type: "beauty" },
  { id: "b", name: "Beta", status: "inactive", type: "fashion" },
  { id: "c", name: "Gamma", status: "active", type: "hotel" },
  { id: "d", name: "Delta", status: "active", type: "not_a_real_type" },
];

vi.mock("@/hooks/api", () => ({
  useChatbots: () => ({
    chatbots: data.empty ? [] : chatbots,
    count: data.empty ? 0 : chatbots.length,
    isLoading: false,
    isError: false,
    error: null,
  }),
  useBatchDeleteChatbots: () => ({ mutateAsync: vi.fn() }),
  useBatchToggleChatbotActive: () => ({ mutateAsync: vi.fn() }),
  useDeleteChatbot: () => ({ mutateAsync: vi.fn() }),
  useToggleChatbotActivate: () => ({ mutate: vi.fn(), isPending: false }),
  useAccounts: () => ({ accounts: [], count: 0, isLoading: false }),
  useAgentLearnRuns: () => ({ runs: data.runs, isLoading: false }),
  isLearnRunOpen: (r?: { status: string }) => r?.status === "RUNNING",
}));

vi.mock("@/modules/sound", () => ({ useUISound: () => vi.fn() }));

vi.mock("@/hooks/api/workspace-analytics", () => ({
  useWorkspaceAnalytics: () => ({ data: {} }),
}));

vi.mock("react-router-dom", async () => {
  const actual =
    await vi.importActual<typeof import("react-router-dom")>(
      "react-router-dom",
    );
  return { ...actual, useLoaderData: () => undefined };
});

import { ChatbotListTable } from "./chatbot-list-table";

const renderTable = () =>
  render(
    <MemoryRouter initialEntries={["/acme/chatbot"]}>
      <Routes>
        <Route path="/:workspaceSlug/chatbot" element={<ChatbotListTable />} />
      </Routes>
    </MemoryRouter>,
  );

describe("ChatbotListTable", () => {
  afterEach(() => {
    data.empty = false;
    data.runs = [];
  });

  it("hides the empty state while an agent is learning", () => {
    data.empty = true;
    data.runs = [
      {
        id: "r1",
        status: "RUNNING",
        step: "read",
        sources: [],
        createdAt: new Date().toISOString(),
      },
    ];
    renderTable();

    expect(screen.queryByText("No agents yet")).toBeNull();
    expect(
      screen.getByRole("link", { name: "View progress" }),
    ).toBeInTheDocument();
  });

  it("offers a create button in the empty state", () => {
    data.empty = true;
    renderTable();

    expect(screen.getByText("No agents yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create agent" })).toHaveAttribute(
      "href",
      "/acme/chatbot/create",
    );
  });

  it("shows the agents as cards, counted beside the title", () => {
    renderTable();

    expect(screen.getAllByRole("article")).toHaveLength(chatbots.length);
    expect(screen.getByText("4 agents")).toBeInTheDocument();
  });

  it("shows checkboxes only once Select is on", () => {
    renderTable();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Select" }));

    expect(screen.getAllByRole("checkbox")).toHaveLength(chatbots.length);
    expect(screen.getByRole("button", { name: "Select" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("renders cards for a new business type and an unknown type", () => {
    renderTable();

    expect(screen.getByText("Gamma")).toBeDefined();
    expect(screen.getByText("Delta")).toBeDefined();
  });
});
