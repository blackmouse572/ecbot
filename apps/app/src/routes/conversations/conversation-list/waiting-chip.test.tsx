import i18n from "@/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ count: 3 }));
vi.mock("@/hooks/api/conversations", () => ({
  usePausedConversationsCount: () => state.count,
}));

import { WaitingChip } from "./waiting-chip";

const Search = () => (
  <output data-testid="search">{useLocation().search}</output>
);

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <WaitingChip />
      <Search />
    </MemoryRouter>,
  );

describe("WaitingChip", () => {
  beforeAll(() => i18n.changeLanguage("vi"));
  beforeEach(() => {
    state.count = 3;
  });

  it("shows how many wait, the same number as the sidebar, and filters on click", () => {
    renderAt("/lumi/conversations?conv_chatbot=c1");
    const chip = screen.getByRole("button", { name: /Chờ bạn\s*3/ });
    expect(chip.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(chip);
    expect(screen.getByTestId("search").textContent).toBe(
      "?conv_chatbot=c1&conv_waiting=1",
    );
    expect(chip.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(chip);
    expect(screen.getByTestId("search").textContent).toBe("?conv_chatbot=c1");
  });

  it("hides while nobody waits, unless the filter is on", () => {
    state.count = 0;
    const { unmount } = renderAt("/lumi/conversations");
    expect(screen.queryByRole("button", { name: /Chờ bạn/ })).toBeNull();
    unmount();

    renderAt("/lumi/conversations?conv_waiting=1");
    expect(screen.getByRole("button", { name: /Chờ bạn/ })).toBeTruthy();
  });
});
