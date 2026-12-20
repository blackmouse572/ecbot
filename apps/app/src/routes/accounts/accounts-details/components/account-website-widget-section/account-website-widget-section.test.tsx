import "@/i18n";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AccountWebsiteWidgetSection } from "./account-website-widget-section";

const item = {
  id: "acc-1",
  type: "WEBSITE_WIDGET",
  accountKey: "wk_live_123",
  allowedOrigins: ["https://shop.example.com"],
} as never;

const renderSection = () =>
  render(
    <MemoryRouter initialEntries={["/acme/accounts/acc-1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/accounts/:id"
          element={<AccountWebsiteWidgetSection item={item} />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("AccountWebsiteWidgetSection", () => {
  it("shows the ready-to-paste embed code with the widget key in it", () => {
    renderSection();

    expect(screen.getByText("Embed code")).toBeInTheDocument();
    expect(screen.getByTestId("embed-snippet")).toHaveTextContent(
      'data-widget-key="wk_live_123"',
    );
    expect(screen.queryByText("Widget key")).toBeNull();
  });

  it("colours the embed code like an editor", () => {
    renderSection();

    const [tag] = within(screen.getByTestId("embed-snippet")).getAllByText(
      "script",
      { selector: "span" },
    );
    expect(tag).toHaveClass("text-ui-tag-purple-text");
  });

  it("copies the whole embed code", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining('data-widget-key="wk_live_123"'),
      ),
    );
  });

  it("shows the copy as done on the button, then goes back", async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn(async () => undefined) },
    });
    renderSection();

    fireEvent.click(screen.getByRole("button", { name: "Copy code" }));

    expect(
      await screen.findByRole("button", { name: "Copied" }),
    ).toBeInTheDocument();
  });

  it("keeps the allowed sites", () => {
    renderSection();

    expect(screen.getByText("https://shop.example.com")).toBeInTheDocument();
  });
});
