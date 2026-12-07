import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { CustomerSheet } from "./customer-sheet";

describe("CustomerSheet", () => {
  it("shows the customer panel in a bottom sheet while open", () => {
    render(
      <CustomerSheet open onOpenChange={() => {}}>
        <p>panel</p>
      </CustomerSheet>,
    );

    const sheet = screen.getByRole("dialog", {
      name: "conversations.customer.panel.title",
    });
    expect(sheet.textContent).toContain("panel");
  });

  it("renders nothing while closed", () => {
    render(
      <CustomerSheet open={false} onOpenChange={() => {}}>
        <p>panel</p>
      </CustomerSheet>,
    );

    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
