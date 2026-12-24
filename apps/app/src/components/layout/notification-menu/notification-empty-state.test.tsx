import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { noRecords } = vi.hoisted(() => ({ noRecords: vi.fn() }));

vi.mock("@repo/ui/common-components", () => ({
  NoRecords: (props: { title: string; message: string }) => {
    noRecords(props);
    return <div data-testid="no-records">{props.title}</div>;
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { NotificationEmptyState } from "./notification-empty-state";

// DESIGN.md §10: an empty state is the shared NoRecords pattern, not a
// hand-built block.
describe("NotificationEmptyState", () => {
  it("uses the shared NoRecords pattern in its small size", () => {
    render(<NotificationEmptyState />);

    expect(screen.getByTestId("no-records")).toBeInTheDocument();
    expect(noRecords).toHaveBeenCalledWith(
      expect.objectContaining({
        size: "small",
        title: "app.menus.notifications.empty",
        message: "app.menus.notifications.emptyHint",
      }),
    );
  });
});
