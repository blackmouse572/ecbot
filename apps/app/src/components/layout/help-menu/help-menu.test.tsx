import "@/i18n";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const bugReport = vi.hoisted(() => ({
  available: false,
  open: vi.fn(async () => {}),
}));

vi.mock("@/modules/error-tracking", () => ({
  bugReportAvailable: () => bugReport.available,
  openBugReport: bugReport.open,
}));

vi.mock("@/routes/enterprise.help-menu-items", () => ({
  enterpriseHelpMenuItems: () => [
    () => <span data-testid="enterprise-help-item">Feature requests</span>,
  ],
}));

import { HelpMenu } from "./help-menu";

const openMenu = async () => {
  const user = userEvent.setup();
  render(<HelpMenu />);
  await user.click(screen.getByRole("button", { name: "Help" }));
};

describe("HelpMenu", () => {
  it("links to the docs and the guide for connecting an AI", async () => {
    await openMenu();

    expect(
      screen.getByRole("menuitem", { name: "Documentation" }),
    ).toHaveAttribute("href", "https://ecbot.dev/en/docs");
    expect(
      screen.getByRole("menuitem", { name: "Connect your AI" }),
    ).toHaveAttribute("href", "https://ecbot.dev/en/docs/dev/mcp");
  });

  it("opens a bug report when error tracking is on", async () => {
    bugReport.available = true;

    await openMenu();
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Report a bug" }),
    );

    expect(bugReport.open).toHaveBeenCalledWith(
      expect.objectContaining({ formTitle: "Report a bug" }),
    );
  });

  it("hides Report a bug when error tracking is off", async () => {
    bugReport.available = false;

    await openMenu();

    expect(screen.queryByRole("menuitem", { name: "Report a bug" })).toBeNull();
  });

  it("shows the enterprise help items", async () => {
    await openMenu();

    expect(screen.getByTestId("enterprise-help-item")).toBeInTheDocument();
  });
});
