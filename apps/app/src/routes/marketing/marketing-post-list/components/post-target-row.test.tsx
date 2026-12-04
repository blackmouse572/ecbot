import "@/i18n";
import i18n from "@/i18n";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeAll, describe, expect, it } from "vitest";
import { PostTargetRow } from "./post-target-row";

describe("PostTargetRow", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("vi");
  });

  it("sends a Telegram bot with no channel to its page to choose one", () => {
    render(
      <MemoryRouter initialEntries={["/lumi/marketing/posts"]}>
        <Routes>
          <Route
            path="/:workspaceSlug/marketing/posts"
            element={
              <PostTargetRow
                target={{
                  accountId: "bot-1",
                  accountName: "Lumi Deals",
                  accountType: "TELEGRAM_BOT",
                  status: "FAILED",
                  errorCode: "CHANNEL_NOT_SET",
                }}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Chọn kênh" })).toHaveAttribute(
      "href",
      "/lumi/accounts/bot-1",
    );
  });
});
