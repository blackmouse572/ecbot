import { afterEach, describe, expect, it, vi } from "vitest";
import { OAUTH_RESULT_CHANNEL, sendOAuthResult } from "./oauth-result";

const success = {
  type: "oauth-success" as const,
  payload: { code: "abc", state: "s1" },
};

describe("sendOAuthResult", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.opener = null;
  });

  it("posts to the opener when the popup still has one", () => {
    const postMessage = vi.fn();
    window.opener = { postMessage };

    sendOAuthResult(success);

    expect(postMessage).toHaveBeenCalledWith(success, window.location.origin);
  });

  // Instagram's login cuts the popup off from the tab that opened it.
  it("sends on the broadcast channel when the opener is gone", async () => {
    window.opener = null;
    const listener = new BroadcastChannel(OAUTH_RESULT_CHANNEL);
    const received = new Promise((resolve) => {
      listener.onmessage = (event) => resolve(event.data);
    });

    expect(() => sendOAuthResult(success)).not.toThrow();

    await expect(received).resolves.toEqual(success);
    listener.close();
  });
});
