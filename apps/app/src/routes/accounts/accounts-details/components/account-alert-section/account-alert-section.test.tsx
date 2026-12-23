import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import "@/i18n";
import {
  AccountAlertSection,
  type AccountAlertSectionProps,
} from "./account-alert-section";

const renderSection = (item: AccountAlertSectionProps["item"]) =>
  render(
    <MemoryRouter initialEntries={["/acme/accounts/acc-1"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/accounts/:id"
          element={<AccountAlertSection item={item} />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("AccountAlertSection", () => {
  it("points an API channel at its callback URL, the last error and its time", () => {
    renderSection({
      id: "acc-1",
      type: "API_CHANNEL",
      status: "ACTIVE",
      sendFailingSince: "2026-11-29T11:46:00.000Z",
      lastSendErrorAt: "2026-11-29T11:46:00.000Z",
      lastSendError: "API channel callback responded with status 429",
    });

    const description = screen.getByText(/^Ecbot could not deliver a reply/);
    expect(description).toHaveTextContent(/HTTP 429/);
    expect(description).toHaveTextContent(/\d{1,2}:\d{2}/);
    expect(description).toHaveTextContent(
      /clears by itself once a reply goes through/i,
    );
    expect(description).not.toHaveTextContent(/page password|reconnect/i);
    expect(
      screen.getByRole("link", { name: "Edit callback URL" }),
    ).toHaveAttribute("href", "/acme/accounts/acc-1/callback-url/edit");
  });

  it("still offers a reconnect for an OAuth channel that keeps failing", () => {
    renderSection({
      id: "acc-1",
      type: "FACEBOOK_PAGE",
      status: "ACTIVE",
      sendFailingSince: "2026-11-29T11:46:00.000Z",
    });

    // The copy leads with what customers see, then the fix.
    expect(
      screen.getByText(/^Customers aren't getting replies on this channel\./),
    ).toHaveTextContent(
      /page password.*clears by itself once a reply goes through/i,
    );
    expect(screen.getByRole("link", { name: "Reconnect" })).toHaveAttribute(
      "href",
      "/acme/accounts/create?platform=FACEBOOK_ACCOUNT",
    );
  });

  it("reports a failing website widget without offering a reconnect", () => {
    renderSection({
      id: "acc-1",
      type: "WEBSITE_WIDGET",
      status: "ACTIVE",
      sendFailingSince: "2026-11-29T11:46:00.000Z",
    });

    const description = screen.getByText(
      /^Customers aren't getting replies on this channel/,
    );

    expect(description).toHaveTextContent(/clears by itself/i);
    expect(description).not.toHaveTextContent(/page password|reconnect/i);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("points a failing KakaoTalk channel at its Open Builder steps, without a reconnect", () => {
    renderSection({
      id: "acc-1",
      type: "KAKAO_CHANNEL",
      status: "ACTIVE",
      sendFailingSince: "2026-11-29T11:46:00.000Z",
    });

    expect(
      screen.getByText(/Check the Skill URL and the Callback step/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says since when the channel has been failing", () => {
    renderSection({
      id: "acc-1",
      type: "ZALO_PAGE",
      status: "ACTIVE",
      sendFailingSince: "2026-11-29T11:46:00.000Z",
    });

    expect(screen.getByText(/^Failing since/)).toHaveTextContent(
      /^Failing since 29 Nov$/,
    );
  });
});
