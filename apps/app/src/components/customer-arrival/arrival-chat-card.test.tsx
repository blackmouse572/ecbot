import { render, screen } from "@testing-library/react";
import "@/i18n";
import { describe, expect, it } from "vitest";
import { ArrivalChatCard } from "./arrival-chat-card";

const base = {
  id: "ar-1",
  key: "6045",
  conversationId: "conv-1",
  accountId: "acc-1",
  messageId: "m-1",
  createdAt: "2026-12-24T09:40:00Z",
};

describe("ArrivalChatCard", () => {
  it("names the ad the customer tapped, with a link to it", () => {
    render(
      <ArrivalChatCard
        arrival={{
          ...base,
          kind: "AD",
          label: "Hộp quà Tết 2027",
          detail: { url: "https://fb.me/ad" },
        }}
      />,
    );

    expect(screen.getByText(/^Tapped your ad · /)).toBeInTheDocument();
    expect(screen.getByText("Hộp quà Tết 2027")).toBeInTheDocument();
    // The whole card is the link.
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "https://fb.me/ad");
    expect(link).toHaveAttribute("title", "View the ad");
    expect(link).toHaveTextContent("Hộp quà Tết 2027");
  });

  it("names the page and the site the visitor came from", () => {
    render(
      <ArrivalChatCard
        arrival={{
          ...base,
          kind: "WEBSITE",
          label: "lumicoffee.vn/hop-qua-tet",
          detail: {
            host: "lumicoffee.vn",
            page: "/hop-qua-tet",
            from: "google",
          },
        }}
      />,
    );

    expect(
      screen.getByText(/^Opened the chat on your website, from Google · /),
    ).toBeInTheDocument();
    expect(screen.getByText("lumicoffee.vn/hop-qua-tet")).toBeInTheDocument();
  });

  it.each(["constructor", "__proto__", "toString"])(
    "shows a site named %s as written",
    (from) => {
      render(
        <ArrivalChatCard
          arrival={{
            ...base,
            kind: "WEBSITE",
            label: "lumicoffee.vn/",
            detail: { host: "lumicoffee.vn", page: "/", from },
          }}
        />,
      );

      expect(
        screen.getByText(
          new RegExp(`^Opened the chat on your website, from ${from} · `),
        ),
      ).toBeInTheDocument();
    },
  );

  it("links only to a web address", () => {
    render(
      <ArrivalChatCard
        arrival={{
          ...base,
          kind: "POST",
          label: "Bánh Tết về rồi",
          detail: { url: "javascript:alert(1)" },
        }}
      />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
