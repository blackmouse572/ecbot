import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { AccountCallback } from "./account-callback";

const postMessage = vi.fn();

function renderAt(search: string) {
  return render(
    <MemoryRouter initialEntries={[`/auth/instagram/callback${search}`]}>
      <AccountCallback />
    </MemoryRouter>,
  );
}

describe("AccountCallback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.opener = { postMessage };
    vi.spyOn(window, "close").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    postMessage.mockReset();
    window.opener = null;
  });

  it("reports the code and state, then closes the popup", () => {
    renderAt("?code=abc&state=s1");

    expect(postMessage).toHaveBeenCalledWith(
      { type: "oauth-success", payload: { code: "abc", state: "s1" } },
      window.location.origin,
    );
    act(() => vi.advanceTimersByTime(1000));
    expect(window.close).toHaveBeenCalled();
  });

  it("reports a denied login as an error", () => {
    renderAt("?error=access_denied&state=s1");

    expect(postMessage).toHaveBeenCalledWith(
      { type: "oauth-error", payload: { error: "access_denied", state: "s1" } },
      window.location.origin,
    );
  });

  // Opened as a normal tab, the browser will not let the page close itself.
  it("tells the person they can close the window when it stays open", () => {
    renderAt("?code=abc&state=s1");

    act(() => vi.advanceTimersByTime(1500));

    expect(screen.getByText("accounts.link.callbackDone")).toBeTruthy();
  });
});
