import "@/i18n";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const me = vi.hoisted(() => ({
  user: { id: "u1", createdAt: "2026-01-01T00:00:00.000Z" } as
    { id: string; createdAt: string } | undefined,
}));

vi.mock("@/hooks/api/users", () => ({ useMe: () => ({ user: me.user }) }));
vi.mock("@/hooks/api/workspace", () => ({
  useResolvedWorkspaceSlug: () => ({ slug: "last-shop", isLoading: false }),
}));

import { CHANGELOG } from "./constants";
import { ChangelogMoment } from "./changelog-moment";

const newest = CHANGELOG[0]!;
const linked = CHANGELOG.find((entry) => entry.route)!;

const renderMoment = (path = "/kunmart/dashboard") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="settings/*" element={<ChangelogMoment />} />
        <Route path=":workspaceSlug/*" element={<ChangelogMoment />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Changelog", () => {
  beforeEach(() => {
    localStorage.clear();
    me.user = { id: "u1", createdAt: "2026-01-01T00:00:00.000Z" };
  });

  it("opens once for an account older than the newest entry", async () => {
    const view = renderMoment();

    const dialog = screen.getByRole("dialog", { name: "What's new" });
    expect(dialog).toHaveTextContent(newest.text.en.title);
    expect(
      // Two entries can share a page, so their links share a name.
      screen.getAllByRole("link", { name: linked.text.en.link })[0],
    ).toHaveAttribute("href", `/kunmart/${linked.route}`);

    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem("ecbot.changelog.seen.u1")).toBe(newest.date);

    view.unmount();
    renderMoment();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the next popup only when nothing is new", async () => {
    const next = <p>next popup</p>;
    const view = render(<ChangelogMoment next={next} />, {
      wrapper: MemoryRouter,
    });
    expect(screen.queryByText("next popup")).not.toBeInTheDocument();

    // Not right after closing either: one popup per visit.
    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByText("next popup")).not.toBeInTheDocument();

    view.unmount();
    render(<ChangelogMoment next={next} />, { wrapper: MemoryRouter });
    expect(screen.getByText("next popup")).toBeInTheDocument();
  });

  it("holds the next popup back until the user has loaded", () => {
    me.user = undefined;
    render(<ChangelogMoment next={<p>next popup</p>} />, {
      wrapper: MemoryRouter,
    });

    expect(screen.queryByText("next popup")).not.toBeInTheDocument();
  });

  it("scrolls the list in the shared scroll area with edge fades", () => {
    renderMoment();

    const dialog = screen.getByRole("dialog", { name: "What's new" });
    expect(
      dialog.querySelector('[data-slot="scroll-area-viewport"]'),
    ).toContainElement(screen.getByText(newest.text.en.title));
    expect(
      dialog.querySelector('[data-testid="changelog-shadow-bottom"]'),
    ).toBeInTheDocument();
  });

  it("links to the last workspace from account settings, which have no slug", () => {
    renderMoment("/settings/profile");

    expect(
      // Two entries can share a page, so their links share a name.
      screen.getAllByRole("link", { name: linked.text.en.link })[0],
    ).toHaveAttribute("href", `/last-shop/${linked.route}`);
  });

  it("stays closed for an account made after the newest entry", () => {
    me.user = { id: "u2", createdAt: `${newest.date}T23:00:00.000Z` };
    renderMoment();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("marks only the entries newer than the last one seen", () => {
    const seen = CHANGELOG.at(-1)!.date;
    localStorage.setItem("ecbot.changelog.seen.u1", seen);
    renderMoment();

    expect(screen.getAllByLabelText("Unread")).toHaveLength(
      CHANGELOG.filter((entry) => entry.date > seen).length,
    );
  });
});
