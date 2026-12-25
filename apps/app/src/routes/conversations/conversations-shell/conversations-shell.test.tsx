import { render, screen, waitFor } from "@testing-library/react";
import { Provider } from "jotai";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockUseMediaQuery } = vi.hoisted(() => ({
  mockUseMediaQuery: vi.fn(),
}));
vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: mockUseMediaQuery,
}));
vi.mock("../conversation-list/conversation-list", () => ({
  ConversationList: () => <div>conversation-list</div>,
}));
vi.mock("../conversation-filters/filter-column", () => ({
  FilterColumn: () => <div>filter-column</div>,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { ConversationsShell } from "./conversations-shell";

const seen = vi.hoisted(() => ({ search: "" }));
const SearchSpy = () => {
  seen.search = useLocation().search;
  return null;
};

const renderAt = (path: string) =>
  render(
    // A fresh store each time, so each test reads its own localStorage.
    <Provider>
      <HelmetProvider>
        <MemoryRouter initialEntries={[path]}>
          <SearchSpy />
          <Routes>
            <Route
              path="/:workspaceSlug/conversations"
              element={<ConversationsShell />}
            >
              <Route index element={<div>empty-state</div>} />
              <Route path=":id" element={<div>thread</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </HelmetProvider>
    </Provider>,
  );

describe("ConversationsShell", () => {
  beforeEach(() => mockUseMediaQuery.mockReset());

  it("on small screens shows only the list when no conversation is open", () => {
    mockUseMediaQuery.mockReturnValue(true);
    renderAt("/lumi/conversations");
    expect(screen.getByText("conversation-list")).toBeInTheDocument();
    expect(screen.queryByText("empty-state")).not.toBeInTheDocument();
  });

  it("on small screens shows only the thread once a conversation is open", () => {
    mockUseMediaQuery.mockReturnValue(true);
    renderAt("/lumi/conversations/abc");
    expect(screen.getByText("thread")).toBeInTheDocument();
    expect(screen.queryByText("conversation-list")).not.toBeInTheDocument();
  });

  it("on desktop shows the list beside the thread", () => {
    mockUseMediaQuery.mockReturnValue(false);
    renderAt("/lumi/conversations/abc");
    expect(screen.getByText("thread")).toBeInTheDocument();
    expect(screen.getByText("conversation-list")).toBeInTheDocument();
  });

  it("on desktop opens the second column before the list, until it is folded", async () => {
    mockUseMediaQuery.mockReturnValue(false);
    localStorage.setItem("conversations.filterColumnOpen", "true");
    const { unmount } = renderAt("/lumi/conversations");
    expect(screen.getByText("filter-column")).toBeInTheDocument();
    unmount();

    localStorage.setItem("conversations.filterColumnOpen", "false");
    renderAt("/lumi/conversations");
    await waitFor(() =>
      expect(screen.queryByText("filter-column")).not.toBeInTheDocument(),
    );
  });

  it("on small screens leaves the second column to the list's chips", () => {
    mockUseMediaQuery.mockReturnValue(true);
    renderAt("/lumi/conversations");
    expect(screen.queryByText("filter-column")).not.toBeInTheDocument();
  });

  describe("remembers the list's filters", () => {
    beforeEach(() => {
      mockUseMediaQuery.mockReturnValue(false);
      localStorage.clear();
    });

    it("opens with the filters left last time", () => {
      localStorage.setItem(
        "conversations.filters.lumi",
        JSON.stringify("?conv_waiting=1&conv_tag=t1"),
      );
      renderAt("/lumi/conversations");
      expect(seen.search).toBe("?conv_waiting=1&conv_tag=t1");
    });

    it("lets a link's own filters win, and keeps them for next time", () => {
      localStorage.setItem(
        "conversations.filters.lumi",
        JSON.stringify("?conv_waiting=1"),
      );
      renderAt("/lumi/conversations/abc?conv_openGap=1&panel=customer");
      expect(seen.search).toBe("?conv_openGap=1&panel=customer");
      expect(
        JSON.parse(localStorage.getItem("conversations.filters.lumi")!),
      ).toBe("?conv_openGap=1");
    });

    it("keeps the remembered filters when a link opens a chat without any", () => {
      localStorage.setItem(
        "conversations.filters.lumi",
        JSON.stringify("?conv_waiting=1"),
      );
      renderAt("/lumi/conversations/abc");
      expect(seen.search).toBe("?conv_waiting=1");
      expect(
        JSON.parse(localStorage.getItem("conversations.filters.lumi")!),
      ).toBe("?conv_waiting=1");
    });

    it("keeps each workspace's filters apart", () => {
      localStorage.setItem(
        "conversations.filters.other",
        JSON.stringify("?conv_waiting=1"),
      );
      renderAt("/lumi/conversations");
      expect(seen.search).toBe("");
    });
  });
});
