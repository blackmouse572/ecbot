import "@/i18n";
import { render, screen } from "@testing-library/react";
import { Provider as JotaiProvider } from "jotai";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { MarketingNewBadge } from "./marketing-new-badge";

const KEY = "ecbot:nav:marketing-new";
const DAY = 24 * 60 * 60 * 1000;

const renderAt = (path: string) =>
  render(
    <JotaiProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path=":workspaceSlug/*" element={<MarketingNewBadge />} />
        </Routes>
      </MemoryRouter>
    </JotaiProvider>,
  );

describe("MarketingNewBadge", () => {
  afterEach(() => localStorage.clear());

  it("says New on Tiếp thị while the owner has not opened it", () => {
    renderAt("/lumi/dashboard");

    expect(screen.getByText("New")).toBeInTheDocument();
  });

  it.each(["/lumi/marketing", "/lumi/marketing/posts", "/lumi/sources"])(
    "goes for good once %s is opened",
    (path) => {
      renderAt(path).unmount();
      renderAt("/lumi/dashboard");

      expect(screen.queryByText("New")).toBeNull();
    },
  );

  it("goes 14 days after it first showed, opened or not", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ firstShownAt: Date.now() - 15 * DAY, visited: false }),
    );
    renderAt("/lumi/dashboard");

    expect(screen.queryByText("New")).toBeNull();
  });
});
