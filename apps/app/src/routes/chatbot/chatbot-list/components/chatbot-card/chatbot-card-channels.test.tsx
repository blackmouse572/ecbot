import { render, screen } from "@testing-library/react";
import "@/i18n";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { ChatbotCardChannels } from "./chatbot-card-channels";

type Account = Parameters<typeof ChatbotCardChannels>[0]["accounts"][number];

const account = (patch: Partial<Account> = {}): Account => ({
  id: "p1",
  type: "FACEBOOK_PAGE",
  name: "Lumi Coffee",
  status: "ACTIVE",
  repliesPaused: false,
  sendFailingSince: null,
  ...patch,
});

const renderChannels = (accounts: Account[]) =>
  render(
    <MemoryRouter initialEntries={["/acme/chatbot"]}>
      <Routes>
        <Route
          path="/:workspaceSlug/chatbot"
          element={<ChatbotCardChannels accounts={accounts} />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe("ChatbotCardChannels", () => {
  it("names each channel and links it to its page", () => {
    renderChannels([account()]);

    expect(screen.getByText("Answers on 1 channel")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Lumi Coffee/ })).toHaveAttribute(
      "href",
      "/acme/accounts/p1",
    );
  });

  it("says since when a channel's replies keep failing", () => {
    const today = new Date();
    today.setHours(20, 30, 0, 0);
    renderChannels([account({ sendFailingSince: today.toISOString() })]);

    expect(screen.getByText("Failing since 20:30")).toBeInTheDocument();
  });

  it("marks a channel the shop paused", () => {
    renderChannels([account({ repliesPaused: true })]);

    expect(screen.getByText("Paused")).toBeInTheDocument();
  });

  it("shows three channels and counts the rest", () => {
    renderChannels(
      ["a", "b", "c", "d", "e"].map((id) =>
        account({ id, name: `Page ${id}` }),
      ),
    );

    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(screen.getByText("+ 2 more")).toBeInTheDocument();
  });

  // Review on #915: the failing channel must not hide behind "+ N more".
  it("lists a failing channel first, even past the third", () => {
    renderChannels([
      ...["a", "b", "c"].map((id) => account({ id, name: `Page ${id}` })),
      account({
        id: "z",
        name: "Zalo shop",
        sendFailingSince: new Date().toISOString(),
      }),
    ]);

    expect(screen.getAllByRole("link")[0]).toHaveTextContent("Zalo shop");
    expect(screen.getByText("+ 1 more")).toBeInTheDocument();
  });

  it("offers to connect a channel when the agent has none", () => {
    renderChannels([]);

    expect(
      screen.getByRole("link", {
        name: "Connect a channel to enable this agent",
      }),
    ).toHaveAttribute("href", "/acme/accounts");
  });
});
