import { act, render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({ runs: [] as Record<string, unknown>[] }));

vi.mock("@/hooks/api", () => ({
  useAgentLearnRuns: () => ({ runs: data.runs, isLoading: false }),
  isLearnRunOpen: (r?: { status: string }) =>
    r?.status === "QUEUED" || r?.status === "RUNNING",
}));

import { markLearnRunOpened } from "@/routes/chatbot/chatbot-create/agent-builder/learn-steps";
import { LearnRunCards } from "./learn-run-cards";
import { useShownLearnRuns } from "./use-shown-learn-runs";

const Cards = () => <LearnRunCards shown={useShownLearnRuns()} />;

const run = (patch: Record<string, unknown> = {}) => ({
  id: "r1",
  status: "RUNNING",
  step: "extract",
  accountIds: ["a1"],
  sources: [
    { accountId: "a1", name: "Bếp Nhà Lan", platform: "FACEBOOK_PAGE" },
  ],
  createdAt: new Date().toISOString(),
  finishedAt: null,
  ...patch,
});

const renderCards = () =>
  render(
    <MemoryRouter initialEntries={["/acme/chatbot"]}>
      <Routes>
        <Route path="/:workspaceSlug/chatbot" element={<Cards />} />
      </Routes>
    </MemoryRouter>,
  );

describe("LearnRunCards", () => {
  beforeEach(() => {
    localStorage.clear();
    data.runs = [];
  });

  it("shows nothing with no learning run", () => {
    const { container } = renderCards();
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the step of a run still learning and links to its progress", () => {
    data.runs = [run()];
    renderCards();

    expect(screen.getByText("Learning")).toBeInTheDocument();
    expect(screen.getByText(/Step 3 \/ 5/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View progress" })).toHaveAttribute(
      "href",
      "/acme/chatbot/create?learnRun=r1",
    );
  });

  it("offers a finished draft until it is opened", () => {
    data.runs = [
      run({
        status: "DONE",
        step: "write",
        finishedAt: new Date().toISOString(),
      }),
    ];
    const { unmount } = renderCards();
    expect(
      screen.getByRole("link", { name: "View draft" }),
    ).toBeInTheDocument();
    unmount();

    markLearnRunOpened("r1");
    const { container } = renderCards();
    expect(container).toBeEmptyDOMElement();
  });

  it("hides a finished draft when its hour is up, without a refetch", () => {
    vi.useFakeTimers();
    try {
      const finished = new Date(Date.now() - 59 * 60 * 1000).toISOString();
      data.runs = [
        run({ status: "DONE", step: "write", finishedAt: finished }),
      ];
      renderCards();
      expect(
        screen.getByRole("link", { name: "View draft" }),
      ).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(61 * 1000);
      });
      expect(screen.queryByRole("link", { name: "View draft" })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows step progress as a progress bar", () => {
    data.runs = [run()];
    renderCards();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "3",
    );
  });

  it("hides failed and cancelled runs", () => {
    data.runs = [
      run({ status: "FAILED" }),
      run({ id: "r2", status: "CANCELLED" }),
    ];
    const { container } = renderCards();
    expect(container).toBeEmptyDOMElement();
  });
});
