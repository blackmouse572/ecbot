import "@/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccountApiChannelSection } from "./account-api-channel-section";

vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@/hooks/use-workspace-params", () => ({
  useWorkspaceParams: () => ({ workspaceSlug: "shop" }),
}));

describe("AccountApiChannelSection", () => {
  it("shows the endpoint and account key a partner needs", () => {
    render(
      <AccountApiChannelSection
        item={
          {
            id: "acc-1",
            type: "API_CHANNEL",
            accountKey: "ak-1",
            callbackUrl: "https://partner.example.com/replies",
          } as never
        }
      />,
    );

    expect(
      screen.getByDisplayValue(/\/api\/v1\/client\/channels\/api\/messages$/),
    ).toBeVisible();
    expect(screen.getByDisplayValue("ak-1")).toBeVisible();
  });

  it("renders nothing for other channels", () => {
    const { container } = render(
      <AccountApiChannelSection
        item={{ id: "acc-2", type: "TELEGRAM_BOT" } as never}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
