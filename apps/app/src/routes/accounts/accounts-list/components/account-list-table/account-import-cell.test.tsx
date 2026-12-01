import "@/i18n";
import { TooltipProvider } from "@medusajs/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AccountImportCell } from "./account-import-cell";

const running = {
  status: "RUNNING",
  days: 90,
  since: "2026-09-02T00:00:00.000Z",
  total: 1200,
  done: 340,
  messages: 5100,
  newCustomers: 85,
  startedAt: "2026-12-01T08:00:00.000Z",
  finishedAt: null,
} as const;

const renderCell = (props: Parameters<typeof AccountImportCell>[0]) =>
  render(
    <TooltipProvider>
      <AccountImportCell {...props} />
    </TooltipProvider>,
  );

describe("AccountImportCell", () => {
  it("shows a dash for a channel without an import", () => {
    renderCell({ type: "FACEBOOK_PAGE", historyImport: null });
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("shows a dash for a channel that cannot import", () => {
    renderCell({ type: "TELEGRAM_BOT", historyImport: running });
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("labels a running import", () => {
    renderCell({ type: "FACEBOOK_PAGE", historyImport: running });
    expect(screen.getByText("Importing")).toBeInTheDocument();
  });

  it("labels an import waiting for an agent", () => {
    renderCell({
      type: "FACEBOOK_PAGE",
      historyImport: { ...running, status: "WAITING_AGENT", total: null },
    });
    expect(screen.getByText("Waiting for agent")).toBeInTheDocument();
  });
});
