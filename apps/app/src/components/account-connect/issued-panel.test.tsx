import i18n from "@/i18n";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IssuedPanel } from "./issued-panel";

describe("IssuedPanel", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("does not warn to keep a website widget key safe, since it is public", () => {
    render(
      <IssuedPanel
        issued={{ kind: "WEBSITE_WIDGET", widgetKey: "wk_1" } as never}
        onDone={vi.fn()}
      />,
    );
    expect(screen.queryByText(/somewhere safe/)).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Paste this code into your website to show the chat. The key is public, so there is nothing to keep secret.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the colour, label and theme options in the embed snippet", () => {
    render(
      <IssuedPanel
        issued={{ kind: "WEBSITE_WIDGET", widgetKey: "wk_1" } as never}
        onDone={vi.fn()}
      />,
    );
    const snippet =
      document.querySelector('pre[data-language="html"]')?.textContent ?? "";

    expect(snippet).toContain("widget.js");
    expect(snippet).toContain('data-widget-key="wk_1"');
    expect(snippet).toContain('data-color="#0f766e"');
    expect(snippet).toContain('data-label="Chat"');
    expect(snippet).toContain('data-theme="light"');
    expect(screen.getByText(/change data-color/)).toBeTruthy();
  });

  it("still warns to keep API channel credentials safe", () => {
    render(
      <IssuedPanel
        issued={
          { kind: "API_CHANNEL", accountKey: "ak", signingSecret: "s" } as never
        }
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByText(/somewhere safe/)).toBeInTheDocument();
  });

  it("shows where to send API channel messages and which secret to send", () => {
    render(
      <IssuedPanel
        issued={{ kind: "API_CHANNEL", accountKey: "ak", signingSecret: "s" }}
        onDone={vi.fn()}
      />,
    );
    expect(
      screen.getByDisplayValue(/\/api\/v1\/client\/channels\/api\/messages$/),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Authorization: Bearer <secret>/)).toHaveLength(
      2,
    );
  });

  it("says kênh, not channel, in Vietnamese", async () => {
    await i18n.changeLanguage("vi");
    render(
      <IssuedPanel
        issued={{ kind: "WEBSITE_WIDGET", widgetKey: "wk_1" } as never}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByText("Đã tạo kênh")).toBeInTheDocument();
  });

  it("labels the done button when the dialog has a next step", () => {
    render(
      <IssuedPanel
        issued={{ kind: "WEBSITE_WIDGET", widgetKey: "wk_1" } as never}
        doneLabel="Continue"
        onDone={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Continue" }),
    ).toBeInTheDocument();
  });

  it("shows a KakaoTalk skill URL to copy and the Open Builder steps", () => {
    render(
      <IssuedPanel
        issued={{
          kind: "KAKAO_CHANNEL",
          skillUrl: "https://api.example.com/public/webhooks/kakao/k/s",
        }}
        onDone={vi.fn()}
      />,
    );

    expect(
      screen.getByDisplayValue(/webhooks\/kakao\/k\/s$/),
    ).toBeInTheDocument();
    expect(screen.getByText("Steps in Open Builder")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(
      screen.getByRole("link", { name: "Kakao i Open Builder" }),
    ).toHaveAttribute("href", "https://chatbot.kakao.com");
  });
});
