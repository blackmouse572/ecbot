import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/api", () => ({
  useStartHistoryImport: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { AccountHistoryImportSection } from "./account-history-import-section";

const historyImport = {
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

const page = { id: "acc-1", type: "FACEBOOK_PAGE" } as const;

const startButton = () => screen.queryByRole("button", { name: "Import" });

describe("AccountHistoryImportSection", () => {
  it("offers to start when the channel has no import yet", () => {
    render(
      <AccountHistoryImportSection item={{ ...page, historyImport: null }} />,
    );
    expect(startButton()).toBeInTheDocument();
  });

  it("offers to start again after a failed import", () => {
    render(
      <AccountHistoryImportSection
        item={{
          ...page,
          historyImport: { ...historyImport, status: "FAILED" },
        }}
      />,
    );
    expect(startButton()).toBeInTheDocument();
  });

  it("shows progress and no start control while an import runs", () => {
    render(<AccountHistoryImportSection item={{ ...page, historyImport }} />);
    expect(screen.getByText("Importing")).toBeInTheDocument();
    expect(screen.getByText("340 / 1,200")).toBeInTheDocument();
    expect(startButton()).not.toBeInTheDocument();
  });

  it("renders nothing for a channel that cannot import", () => {
    const { container } = render(
      <AccountHistoryImportSection
        item={{ id: "acc-2", type: "TELEGRAM_BOT", historyImport: null }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
