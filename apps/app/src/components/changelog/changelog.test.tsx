import "@/i18n";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const me = vi.hoisted(() => ({
  user: { id: "u1", createdAt: "2026-01-01T00:00:00.000Z" },
}));

vi.mock("@/hooks/api/users", () => ({ useMe: () => ({ user: me.user }) }));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "kunmart" }),
}));
vi.mock("./constants", () => {
  const text = (title: string, link?: string) => ({
    vi: { title, body: "…", link },
    en: { title, body: "…", link },
  });

  return {
    CHANGELOG_STORAGE_PREFIX: "ecbot.changelog.seen",
    CHANGELOG: [
      {
        id: "a",
        date: "2026-12-14",
        kind: "new",
        route: "dashboard",
        text: text("Things that need you, on Overview", "Open Overview"),
      },
      { id: "b", date: "2026-12-11", kind: "new", text: text("Receipts") },
      { id: "c", date: "2026-12-10", kind: "new", text: text("Reminders") },
    ],
  };
});

import { ChangelogMoment } from "./changelog-moment";

const renderMoment = () =>
  render(
    <MemoryRouter>
      <ChangelogMoment />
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
    expect(dialog).toHaveTextContent("Things that need you, on Overview");
    expect(screen.getByRole("link", { name: "Open Overview" })).toHaveAttribute(
      "href",
      "/kunmart/dashboard",
    );

    await userEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(localStorage.getItem("ecbot.changelog.seen.u1")).toBe("2026-12-14");

    view.unmount();
    renderMoment();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("stays closed for an account made after the newest entry", () => {
    me.user = { id: "u2", createdAt: "2026-12-14T09:00:00.000Z" };
    renderMoment();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("marks only the entries newer than the last one seen", () => {
    localStorage.setItem("ecbot.changelog.seen.u1", "2026-12-10");
    renderMoment();

    expect(screen.getAllByLabelText("Unread")).toHaveLength(2);
  });
});
