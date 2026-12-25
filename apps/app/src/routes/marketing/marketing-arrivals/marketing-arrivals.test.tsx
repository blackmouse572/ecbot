import { TooltipProvider } from "@medusajs/ui";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { MemoryRouter } from "react-router-dom";
import i18n from "@/i18n";
import { beforeAll, describe, expect, it, vi } from "vitest";

// jsdom has no scrolling; the table resets its scroll on load.
Element.prototype.scroll = vi.fn();

const row = (
  kind: string,
  key: string,
  label: string | null,
  newCustomers: number,
  purchased: number,
  lastAt: string,
) => ({
  kind,
  key,
  label,
  detail: kind === "WEBSITE" ? { from: "google" } : {},
  newCustomers,
  conversations: newCustomers + 1,
  purchased,
  lastAt,
  platforms: ["FACEBOOK_PAGE"],
  trend: [],
});
const report = {
  from: "2026-12-18T00:00:00.000Z",
  to: "2026-12-25T00:00:00.000Z",
  kinds: [
    { kind: "AD", newCustomers: 7, previousNewCustomers: 2 },
    { kind: "WEBSITE", newCustomers: 3, previousNewCustomers: 3 },
  ],
  rows: [
    row("AD", "6045", "Hộp quà Tết 2027", 5, 2, "2026-12-20T09:40:00Z"),
    row("WEBSITE", "shop.vn/a:b", "shop.vn/a:b", 3, 0, "2026-12-24T09:40:00Z"),
    row("AD", "6046", "Bánh quy hộp", 2, 0, "2026-12-22T09:40:00Z"),
  ],
};

vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "lumi" }),
}));
const useCustomerArrivalReport = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/api/customer-arrivals", () => ({ useCustomerArrivalReport }));
useCustomerArrivalReport.mockImplementation(() => ({
  report,
  isLoading: false,
  isError: false,
  error: null,
}));

import { MarketingArrivals } from "./marketing-arrivals";

const renderPage = (url = "/") =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <TooltipProvider>
          <MarketingArrivals />
        </TooltipProvider>
      </MemoryRouter>
    </HelmetProvider>,
  );

const sources = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[0].textContent);

describe("MarketingArrivals", () => {
  beforeAll(() => i18n.changeLanguage("vi"));

  it("sums up new customers, the kind and the source that brought most", () => {
    renderPage();

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "10 khách mới, 7 từ quảng cáo",
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("arrivals-summary")).toHaveTextContent(
      "Hộp quà Tết 2027 mang nhiều khách nhất: 5 khách, 2 đã mua.",
    );
  });

  it("lists every source with its kind, most new customers first", () => {
    renderPage();

    expect(sources()).toEqual([
      "Hộp quà Tết 2027Quảng cáo",
      "shop.vn/a:bWebsite, từ Google",
      "Bánh quy hộpQuảng cáo",
    ]);
  });

  it("filters by a kind chip, and the picked chip again clears it", () => {
    renderPage();
    const chip = screen.getByRole("button", { name: /Website/ });

    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-pressed", "true");
    expect(sources()).toEqual(["shop.vn/a:bWebsite, từ Google"]);

    fireEvent.click(chip);
    expect(sources()).toHaveLength(3);
  });

  it("sorts by the sort button's choice from the link", () => {
    renderPage("/?order=-lastAt");

    expect(sources()[0]).toBe("shop.vn/a:bWebsite, từ Google");
  });

  it("opens Khách hàng filtered to the source a row is about", () => {
    renderPage();

    expect(
      screen.getAllByRole("link").map((link) => link.getAttribute("href")),
    ).toContain(
      `/lumi/customers?arrivalSource=${encodeURIComponent(
        `WEBSITE:${encodeURIComponent("shop.vn/a:b")}`,
      )}`,
    );
  });
});
