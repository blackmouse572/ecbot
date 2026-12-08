import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { OAUTH_RESULT_CHANNEL } from "@/libs/oauth-result";
import { useOAuthLogin } from "./use-oauth-login";

let seed = 0;

function stubRandomValues() {
  seed = 0;
  vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation(
    (arr: A) => {
      seed += 1;
      (arr as Uint8Array).fill(seed);
      return arr;
    },
  );
}

function stateFromOpenedUrl(openMock: ReturnType<typeof vi.fn>) {
  const url = openMock.mock.calls.at(-1)?.[0] as string;
  return new URL(url, "https://example.test").searchParams.get("state");
}

function dispatchOAuthSuccess(
  payload: Record<string, unknown>,
  origin = window.location.origin,
) {
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { type: "oauth-success", payload },
      origin,
    }),
  );
}

describe("useOAuthLogin", () => {
  beforeEach(() => {
    sessionStorage.clear();
    stubRandomValues();
    // A live popup: a null return now means "popup blocked".
    vi.spyOn(window, "open").mockImplementation(
      () => ({ closed: false }) as Window,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("appends a per-click state to the authorize URL and stores it in sessionStorage", () => {
    const { result } = renderHook(() => useOAuthLogin("FACEBOOK_ACCOUNT", {}));

    result.current.handleLinkClick();

    const openMock = window.open as ReturnType<typeof vi.fn>;
    const state = stateFromOpenedUrl(openMock);
    expect(state).toBeTruthy();
    expect(sessionStorage.getItem("oauth-state:FACEBOOK_ACCOUNT")).toBe(state);
  });

  // Meta App Review rejects any permission the product cannot show in use,
  // so the login asks only for what Messenger needs.
  it("asks Facebook only for the permissions Messenger uses", () => {
    const { result } = renderHook(() => useOAuthLogin("FACEBOOK_ACCOUNT", {}));

    result.current.handleLinkClick();

    const openMock = window.open as ReturnType<typeof vi.fn>;
    const url = new URL(openMock.mock.calls.at(-1)?.[0] as string);
    expect(url.searchParams.get("scope")?.split(",").sort()).toEqual([
      "business_management",
      "pages_manage_metadata",
      "pages_messaging",
      "pages_read_engagement",
      "pages_show_list",
    ]);
  });

  // Instagram Login (no Facebook Page); the Basic Display scopes are retired.
  it("asks Instagram for the Instagram Login messaging permissions", () => {
    vi.stubEnv("VITE_INSTAGRAM_APP_ID", "IG_APP");
    vi.stubEnv(
      "VITE_INSTAGRAM_REDIRECT_URI",
      "https://app.test/auth/instagram/callback",
    );
    const { result } = renderHook(() => useOAuthLogin("INSTAGRAM_ACCOUNT", {}));

    result.current.handleLinkClick();

    const openMock = window.open as ReturnType<typeof vi.fn>;
    const url = new URL(openMock.mock.calls.at(-1)?.[0] as string);
    vi.unstubAllEnvs();
    expect(url.origin + url.pathname).toBe(
      "https://www.instagram.com/oauth/authorize",
    );
    expect(url.searchParams.get("client_id")).toBe("IG_APP");
    expect(url.searchParams.get("redirect_uri")).toBe(
      "https://app.test/auth/instagram/callback",
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("state")).toBe(
      sessionStorage.getItem("oauth-state:INSTAGRAM_ACCOUNT"),
    );
    expect(url.searchParams.get("scope")?.split(",").sort()).toEqual([
      "instagram_business_basic",
      "instagram_business_manage_messages",
    ]);
  });

  // Bật đăng bài: the publish scope is asked only from that button.
  it("asks to publish posts only for Bật đăng bài, again even after a no", () => {
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { publish: true }),
    );
    result.current.handleLinkClick();
    const openMock = window.open as ReturnType<typeof vi.fn>;
    const fb = new URL(openMock.mock.calls.at(-1)?.[0] as string);
    expect(fb.searchParams.get("scope")?.split(",")).toContain(
      "pages_manage_posts",
    );
    expect(fb.searchParams.get("auth_type")).toBe("rerequest");

    const ig = renderHook(() =>
      useOAuthLogin("INSTAGRAM_ACCOUNT", { publish: true }),
    );
    ig.result.current.handleLinkClick();
    const igUrl = new URL(openMock.mock.calls.at(-1)?.[0] as string);
    expect(igUrl.searchParams.get("scope")?.split(",")).toContain(
      "instagram_business_content_publish",
    );
  });

  it("generates a different state on each click", () => {
    const { result } = renderHook(() => useOAuthLogin("FACEBOOK_ACCOUNT", {}));
    const openMock = window.open as ReturnType<typeof vi.fn>;

    result.current.handleLinkClick();
    const firstState = stateFromOpenedUrl(openMock);

    result.current.handleLinkClick();
    const secondState = stateFromOpenedUrl(openMock);

    expect(firstState).not.toBe(secondState);
  });

  it("replaces the static state on Zalo and TikTok authorize URLs", () => {
    const openMock = window.open as ReturnType<typeof vi.fn>;

    const { result: zalo } = renderHook(() =>
      useOAuthLogin("ZALO_ACCOUNT", {}),
    );
    zalo.current.handleLinkClick();
    const zaloUrl = openMock.mock.calls.at(-1)?.[0] as string;
    expect(zaloUrl).not.toContain("state=zalo");
    expect(new URL(zaloUrl).searchParams.get("state")).toBeTruthy();

    const { result: tiktok } = renderHook(() =>
      useOAuthLogin("TIKTOK_SHOP", {}),
    );
    tiktok.current.handleLinkClick();
    const tiktokUrl = openMock.mock.calls.at(-1)?.[0] as string;
    expect(tiktokUrl).not.toContain("state=tiktok");
    expect(new URL(tiktokUrl).searchParams.get("state")).toBeTruthy();
  });

  it("calls onSuccess when the callback state matches the stored state", () => {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onSuccess, onError }),
    );

    result.current.handleLinkClick();
    const openMock = window.open as ReturnType<typeof vi.fn>;
    const state = stateFromOpenedUrl(openMock);

    dispatchOAuthSuccess({ code: "abc", state });

    expect(onSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ code: "abc" }),
    );
    expect(onError).not.toHaveBeenCalled();
  });

  it("calls onError and not onSuccess when the state is missing", () => {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onSuccess, onError }),
    );

    result.current.handleLinkClick();
    dispatchOAuthSuccess({ code: "abc" });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });

  it("calls onError and not onSuccess when the state does not match", () => {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onSuccess, onError }),
    );

    result.current.handleLinkClick();
    dispatchOAuthSuccess({ code: "abc", state: "not-the-real-state" });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });

  it("ignores a replayed message reusing an already-consumed state", () => {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onSuccess, onError }),
    );

    result.current.handleLinkClick();
    const openMock = window.open as ReturnType<typeof vi.fn>;
    const state = stateFromOpenedUrl(openMock);

    dispatchOAuthSuccess({ code: "abc", state });
    expect(onSuccess).toHaveBeenCalledTimes(1);

    dispatchOAuthSuccess({ code: "abc", state });
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("ignores messages from a different origin", () => {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onSuccess, onError }),
    );

    result.current.handleLinkClick();
    const openMock = window.open as ReturnType<typeof vi.fn>;
    const state = stateFromOpenedUrl(openMock);

    dispatchOAuthSuccess({ code: "abc", state }, "https://evil.example");

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});

describe("useOAuthLogin — WhatsApp", () => {
  const open = vi.fn();

  beforeEach(() => {
    vi.stubEnv("VITE_FACEBOOK_APP_ID", "APP");
    vi.stubEnv(
      "VITE_FACEBOOK_REDIRECT_URI",
      "https://app.test/auth/facebook/callback",
    );
    vi.stubEnv("VITE_WHATSAPP_CONFIG_ID", "CFG");
    vi.spyOn(window, "open").mockImplementation(open);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    open.mockReset();
  });

  // A plain facebook.com popup, not Meta's JS SDK: ad-blockers stop the SDK
  // script but not a navigation to facebook.com.
  it("opens Meta's login dialog with the WhatsApp Embedded Signup configuration", () => {
    const { result } = renderHook(() => useOAuthLogin("WHATSAPP_BUSINESS", {}));

    result.current.handleLinkClick();

    const url = new URL(open.mock.calls[0][0]);
    // Same shape the JS SDK's FB.login sends, minus the SDK-only channel.
    expect(url.origin + url.pathname).toBe(
      "https://www.facebook.com/v23.0/dialog/oauth",
    );
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "APP",
      redirect_uri: "https://app.test/auth/facebook/callback",
      config_id: "CFG",
      response_type: "code",
      override_default_response_type: "true",
      display: "popup",
    });
    // v4 sends only `setup`; `sessionInfoVersion` makes the popup report to
    // an SDK listener in the opener, which does not exist without the SDK.
    expect(JSON.parse(url.searchParams.get("extras")!)).toEqual({ setup: {} });
    expect(url.searchParams.has("scope")).toBe(false);
  });
});

describe("useOAuthLogin — Threads", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.stubEnv("VITE_THREADS_APP_ID", "TAPP");
    vi.stubEnv(
      "VITE_THREADS_REDIRECT_URI",
      "https://app.test/auth/threads/callback",
    );
    vi.spyOn(window, "open").mockImplementation(() => fakePopup());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("opens Threads Login with the reply and mention scopes and a bound state", () => {
    const { result } = renderHook(() => useOAuthLogin("THREADS_ACCOUNT", {}));

    result.current.handleLinkClick();

    const openMock = window.open as ReturnType<typeof vi.fn>;
    const url = new URL(openMock.mock.calls[0][0]);
    expect(url.origin + url.pathname).toBe(
      "https://threads.com/oauth/authorize",
    );
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "TAPP",
      redirect_uri: "https://app.test/auth/threads/callback",
      scope:
        "threads_basic,threads_content_publish,threads_read_replies,threads_manage_replies,threads_manage_mentions",
      response_type: "code",
    });
    expect(sessionStorage.getItem("oauth-state:THREADS_ACCOUNT")).toBe(
      url.searchParams.get("state"),
    );
  });
});

function fakePopup(closed = false) {
  return { closed } as Window;
}

function postMessage(type: string, payload?: unknown) {
  window.dispatchEvent(
    new MessageEvent("message", {
      origin: window.location.origin,
      data: { type, payload },
    }),
  );
}

describe("useOAuthLogin popup lifecycle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("reports an error immediately when the popup is blocked (window.open returns null)", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    const onError = vi.fn();
    const onClosed = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onError, onClosed }),
    );

    result.current.handleLinkClick();

    expect(onError).toHaveBeenCalledTimes(1);
    expect(onClosed).not.toHaveBeenCalled();
  });

  it("reports 'closed' (not an error) when the popup closes without ever sending a message", () => {
    const popup = fakePopup(false);
    vi.spyOn(window, "open").mockReturnValue(popup);
    // Closing the popup hands focus back to this tab.
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const onError = vi.fn();
    const onClosed = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onError, onClosed }),
    );

    result.current.handleLinkClick();
    expect(onClosed).not.toHaveBeenCalled();

    (popup as { closed: boolean }).closed = true;
    vi.advanceTimersByTime(500);

    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("does not report 'closed' after a success message, even if the popup closes afterwards", () => {
    const popup = fakePopup(false);
    vi.spyOn(window, "open").mockReturnValue(popup);
    const onSuccess = vi.fn();
    const onClosed = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onSuccess, onClosed }),
    );

    result.current.handleLinkClick();
    const state = stateFromOpenedUrl(window.open as ReturnType<typeof vi.fn>);
    postMessage("oauth-success", { code: "abc", state });
    expect(onSuccess).toHaveBeenCalledWith({ code: "abc", state });

    (popup as { closed: boolean }).closed = true;
    vi.advanceTimersByTime(1000);

    expect(onClosed).not.toHaveBeenCalled();
  });

  it("still reports onError for an oauth-error message", () => {
    vi.spyOn(window, "open").mockReturnValue(fakePopup(false));
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("FACEBOOK_ACCOUNT", { onError }),
    );

    result.current.handleLinkClick();
    postMessage("oauth-error", { error: "denied" });

    expect(onError).toHaveBeenCalledWith("denied");
  });
});

// Instagram's login cuts the popup off from this tab: the callback page
// reports on a broadcast channel, and the popup looks closed from here.
describe("useOAuthLogin without an opener link", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function broadcast(type: string, payload?: unknown) {
    const channel = new BroadcastChannel(OAUTH_RESULT_CHANNEL);
    channel.postMessage({ type, payload });
    channel.close();
  }

  it("accepts the result from the broadcast channel", async () => {
    vi.spyOn(window, "open").mockReturnValue(fakePopup(false));
    const onSuccess = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("INSTAGRAM_ACCOUNT", { onSuccess }),
    );

    result.current.handleLinkClick();
    const state = stateFromOpenedUrl(window.open as ReturnType<typeof vi.fn>);
    broadcast("oauth-success", { code: "abc", state });

    await vi.waitFor(() =>
      expect(onSuccess).toHaveBeenCalledWith({ code: "abc", state }),
    );
  });

  // Every ecbot tab hears the channel; only the one that opened a popup acts.
  it("ignores a broadcast result when this tab opened no popup", async () => {
    const onSuccess = vi.fn();
    const onError = vi.fn();
    renderHook(() =>
      useOAuthLogin("INSTAGRAM_ACCOUNT", { onSuccess, onError }),
    );

    broadcast("oauth-success", { code: "abc", state: "other-tab" });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  // A sign-in finished in another tab, or by another platform's hook in this
  // one, carries a state this hook never stored.
  it("ignores a broadcast result whose state is not this hook's", async () => {
    vi.spyOn(window, "open").mockReturnValue(fakePopup(false));
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("ZALO_ACCOUNT", { onSuccess, onError }),
    );

    result.current.handleLinkClick();
    const state = stateFromOpenedUrl(window.open as ReturnType<typeof vi.fn>);
    broadcast("oauth-success", { code: "abc", state: "instagram-click" });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("oauth-state:ZALO_ACCOUNT")).toBe(state);
  });

  // The person looked at this tab while still signing in on Instagram.
  it("still delivers a result that arrives after 'closed' was reported", async () => {
    vi.spyOn(window, "open").mockReturnValue(fakePopup(true));
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const onSuccess = vi.fn();
    const onClosed = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("INSTAGRAM_ACCOUNT", { onSuccess, onClosed }),
    );

    result.current.handleLinkClick();
    const state = stateFromOpenedUrl(window.open as ReturnType<typeof vi.fn>);
    await vi.waitFor(() => expect(onClosed).toHaveBeenCalledTimes(1));
    broadcast("oauth-success", { code: "abc", state });

    await vi.waitFor(() =>
      expect(onSuccess).toHaveBeenCalledWith({ code: "abc", state }),
    );
  });

  it("waits for this tab to get focus back before reporting 'closed'", () => {
    vi.useFakeTimers();
    const popup = fakePopup(false);
    vi.spyOn(window, "open").mockReturnValue(popup);
    const hasFocus = vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const onClosed = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("INSTAGRAM_ACCOUNT", { onClosed }),
    );

    result.current.handleLinkClick();
    (popup as { closed: boolean }).closed = true;
    vi.advanceTimersByTime(500);
    expect(onClosed).not.toHaveBeenCalled();

    hasFocus.mockReturnValue(true);
    window.dispatchEvent(new FocusEvent("focus"));
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("does not report 'closed' when the result arrives before focus returns", () => {
    vi.useFakeTimers();
    const popup = fakePopup(false);
    vi.spyOn(window, "open").mockReturnValue(popup);
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const onSuccess = vi.fn();
    const onClosed = vi.fn();
    const { result } = renderHook(() =>
      useOAuthLogin("INSTAGRAM_ACCOUNT", { onSuccess, onClosed }),
    );

    result.current.handleLinkClick();
    const state = stateFromOpenedUrl(window.open as ReturnType<typeof vi.fn>);
    (popup as { closed: boolean }).closed = true;
    vi.advanceTimersByTime(500);
    postMessage("oauth-success", { code: "abc", state });
    window.dispatchEvent(new FocusEvent("focus"));

    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onClosed).not.toHaveBeenCalled();
  });
});
