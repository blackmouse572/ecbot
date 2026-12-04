import "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const choose = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/api", () => ({
  useChooseTelegramPostChat: () => ({ mutate: choose, isPending: false }),
}));

import { AccountTelegramChannelSection } from "./account-telegram-channel-section";

const bot = {
  id: "bot-1",
  type: "TELEGRAM_BOT",
  link: "https://t.me/lumi_shop_bot",
} as const;

describe("AccountTelegramChannelSection", () => {
  it("lets the shop pick another channel the bot can post in", () => {
    render(
      <AccountTelegramChannelSection
        item={{
          ...bot,
          telegramPostChatId: "-100",
          telegramPostChats: [
            { id: "-100", title: "Lumi Deals", username: "lumideals" },
            { id: "-200", title: "Lumi VIP" },
          ],
        }}
      />,
    );

    expect(screen.getByRole("radio", { name: /Lumi Deals/ })).toBeChecked();
    expect(screen.getByText("t.me/lumideals")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Lumi VIP/ }));

    expect(choose).toHaveBeenCalledWith("-200", expect.anything());
  });

  it("shows how to add the bot to a channel when it has none", () => {
    render(
      <AccountTelegramChannelSection
        item={{ ...bot, telegramPostChats: [] }}
      />,
    );

    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    expect(screen.getAllByText(/@lumi_shop_bot/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Remove it as an admin/)).toBeInTheDocument();
  });

  it("shows nothing for other channels", () => {
    const { container } = render(
      <AccountTelegramChannelSection
        item={{ id: "p", type: "FACEBOOK_PAGE", link: "" }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
