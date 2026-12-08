import { analytics } from "@/analytics/analytics";
import {
  analyticsChannel,
  type ClientConnectFailureReason,
} from "@/analytics/analytics-events";
import {
  OAUTH_RESULT_CHANNEL,
  type OAuthResultMessage,
} from "@/libs/oauth-result";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

type UseOAuthLoginProps = {
  onSuccess?: (data: { code: string }) => void;
  onError?: (error: string) => void;
  /** The popup closed on its own, without ever sending a message. Not
   * treated as an error, the person may have just changed their mind. */
  onClosed?: () => void;
  /** Bật đăng bài: also ask to publish posts. Only Facebook and Instagram
   * need it; asked here, never in the normal connect, so a shop that only
   * chats is never shown a scope Meta has not approved for it. */
  publish?: boolean;
};

const POPUP_POLL_MS = 500;

type PlatformConfig = {
  url: string;
  windowTitle: string;
};

function getFacebookConfig(state: string, publish = false): PlatformConfig {
  const appId = import.meta.env.VITE_FACEBOOK_APP_ID;
  const redirectUri = import.meta.env.VITE_FACEBOOK_REDIRECT_URI;
  // Only what the product uses: Meta App Review rejects the rest. List the
  // person's Pages (also those owned through a business portfolio), read the
  // Page profile, subscribe its webhook, and send and receive messages.
  const permissions = [
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_metadata",
    "pages_messaging",
    "business_management",
    ...(publish ? ["pages_manage_posts"] : []),
  ].join(",");
  // rerequest shows the prompt again to someone who once said no to it.
  const rerequest = publish ? "&auth_type=rerequest" : "";
  return {
    url: `https://www.facebook.com/dialog/oauth?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${permissions}&state=${state}${rerequest}`,
    windowTitle: "Facebook Login",
  };
}

const WHATSAPP_GRAPH_API_VERSION = "v23.0";

// WhatsApp Embedded Signup opened as a plain facebook.com popup rather than
// through Meta's JS SDK, which ad-blockers stop. The config_id replaces scopes;
// the redirect carries only a code, so the backend finds the shared WhatsApp
// Business account and numbers itself. Reuses the Facebook callback page.
function getWhatsAppConfig(): PlatformConfig {
  // Mirrors what FB.login sends for Embedded Signup v4, minus the SDK's own
  // response channel: our redirect_uri receives the code instead.
  const params = new URLSearchParams({
    client_id: import.meta.env.VITE_FACEBOOK_APP_ID,
    redirect_uri: import.meta.env.VITE_FACEBOOK_REDIRECT_URI,
    config_id: import.meta.env.VITE_WHATSAPP_CONFIG_ID,
    response_type: "code",
    override_default_response_type: "true",
    display: "popup",
    // v4 sends only `setup`. `sessionInfoVersion` would make the popup report
    // to an SDK listener in this window, which does not exist without the SDK.
    extras: JSON.stringify({ setup: {} }),
  });
  return {
    url: `https://www.facebook.com/${WHATSAPP_GRAPH_API_VERSION}/dialog/oauth?${params}`,
    windowTitle: "WhatsApp Signup",
  };
}

function getInstagramConfig(state: string, publish = false): PlatformConfig {
  const appId = import.meta.env.VITE_INSTAGRAM_APP_ID;
  const redirectUri = import.meta.env.VITE_INSTAGRAM_REDIRECT_URI;
  const scope = [
    "instagram_business_basic",
    "instagram_business_manage_messages",
    ...(publish ? ["instagram_business_content_publish"] : []),
  ].join(",");
  return {
    url: `https://www.instagram.com/oauth/authorize?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=${scope}&response_type=code&state=${state}`,
    windowTitle: "Instagram Login",
  };
}

// Threads Login: replies and mentions arrive by webhook once the profile
// grants these, and the bot answers with threads_manage_replies.
function getThreadsConfig(state: string): PlatformConfig {
  const params = new URLSearchParams({
    client_id: import.meta.env.VITE_THREADS_APP_ID,
    redirect_uri: import.meta.env.VITE_THREADS_REDIRECT_URI,
    scope: [
      "threads_basic",
      // Replies go out through the publishing endpoints (/threads and
      // /threads_publish), which need this scope for non-testers.
      "threads_content_publish",
      "threads_read_replies",
      "threads_manage_replies",
      "threads_manage_mentions",
    ].join(","),
    response_type: "code",
    state,
  });
  return {
    url: `https://threads.com/oauth/authorize?${params}`,
    windowTitle: "Threads Login",
  };
}

function getZaloConfig(state: string): PlatformConfig {
  const appId = import.meta.env.VITE_ZALO_APP_ID;
  const redirectUri = import.meta.env.VITE_ZALO_REDIRECT_URI;
  return {
    url: `https://oauth.zaloapp.com/v4/oa/permission?app_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`,
    windowTitle: "Zalo Login",
  };
}

function getTikTokShopConfig(state: string): PlatformConfig {
  const appKey = import.meta.env.VITE_TIKTOK_APP_KEY;
  const redirectUri = import.meta.env.VITE_TIKTOK_REDIRECT_URI;
  return {
    url: `https://auth.tiktok-shops.com/oauth/authorize?app_key=${appKey}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${state}`,
    windowTitle: "TikTok Shop Login",
  };
}

function getShopeeConfig(): PlatformConfig {
  // Shopee auth URL requires HMAC signing — use the backend-provided URL,
  // which builds its own redirect. We don't append or verify state here.
  const redirectUri = import.meta.env.VITE_SHOPEE_REDIRECT_URI;
  return {
    url: `/api/account/shopee-auth-url?redirect_uri=${encodeURIComponent(redirectUri)}`,
    windowTitle: "Shopee Login",
  };
}

const PLATFORM_CONFIGS: Record<
  string,
  (state: string, publish?: boolean) => PlatformConfig
> = {
  FACEBOOK_ACCOUNT: getFacebookConfig,
  INSTAGRAM_ACCOUNT: getInstagramConfig,
  ZALO_ACCOUNT: getZaloConfig,
  TIKTOK_SHOP: getTikTokShopConfig,
  SHOPEE_SHOP: getShopeeConfig,
  WHATSAPP_BUSINESS: getWhatsAppConfig,
  THREADS_ACCOUNT: getThreadsConfig,
};

// Platforms whose authorize URL we build ourselves, so we can bind a
// per-click state to the popup and verify it comes back unchanged. Shopee's
// URL is server-built (see getShopeeConfig) and out of scope for this check.
const STATEFUL_PLATFORMS = new Set([
  "FACEBOOK_ACCOUNT",
  "INSTAGRAM_ACCOUNT",
  "ZALO_ACCOUNT",
  "TIKTOK_SHOP",
  "THREADS_ACCOUNT",
]);

function oauthStateKey(platform: string) {
  return `oauth-state:${platform}`;
}

function generateState(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/** Platforms whose connect flow starts in this hook's sign-in popup. */
export const isOAuthPlatform = (platform: string) =>
  platform in PLATFORM_CONFIGS;

const connectFailed = (platform: string, reason: ClientConnectFailureReason) =>
  analytics.capture("channel_connect_failed", {
    channel: analyticsChannel(platform),
    step: "auth",
    reason,
  });

export function useOAuthLogin(
  platform: string,
  { onSuccess, onError, onClosed, publish = false }: UseOAuthLoginProps,
) {
  const { t } = useTranslation();

  // A ref so the popup poll and the message listener always call the
  // latest handlers without re-subscribing (and re-opening a new listener)
  // on every render.
  const handlers = useRef({ onSuccess, onError, onClosed });
  handlers.current = { onSuccess, onError, onClosed };

  const pollRef = useRef<ReturnType<typeof window.setInterval> | null>(null);
  // True once a message (success or error) settled this popup, so a
  // `closed` detected afterwards (the popup closing itself, or the person
  // closing it after seeing a result) is never reported as `onClosed` too.
  const settledRef = useRef(false);
  const stopWaitingForFocusRef = useRef<(() => void) | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    stopWaitingForFocusRef.current?.();
    stopWaitingForFocusRef.current = null;
  }, []);

  const handleLinkClick = useCallback(() => {
    const configFn = PLATFORM_CONFIGS[platform];
    if (!configFn) {
      connectFailed(platform, "unsupported");
      handlers.current.onError?.(`Unsupported platform: ${platform}`);
      return;
    }

    analytics.capture("channel_connect_started", {
      channel: analyticsChannel(platform),
    });
    const state = generateState();
    if (STATEFUL_PLATFORMS.has(platform)) {
      sessionStorage.setItem(oauthStateKey(platform), state);
    }

    const { url, windowTitle } = configFn(state, publish);
    const width = 600;
    const height = 700;
    const left = window.innerWidth / 2 - width / 2 + window.screenX;
    const top = window.innerHeight / 2 - height / 2 + window.screenY;

    const popup = window.open(
      url,
      windowTitle,
      `width=${width},height=${height},top=${top},left=${left}`,
    );

    if (!popup) {
      connectFailed(platform, "popup_blocked");
      handlers.current.onError?.("popup-blocked");
      return;
    }

    stopPolling();
    settledRef.current = false;
    const reportClosed = () => {
      stopPolling();
      if (!settledRef.current) handlers.current.onClosed?.();
    };
    pollRef.current = window.setInterval(() => {
      if (!popup.closed) return;
      // A login page that cuts the popup off from this tab (Instagram) makes
      // it look closed while the person is still signing in there. A popup
      // they really closed hands focus back to this tab.
      if (document.hasFocus()) return reportClosed();
      stopPolling();
      window.addEventListener("focus", reportClosed, { once: true });
      stopWaitingForFocusRef.current = () =>
        window.removeEventListener("focus", reportClosed);
    }, POPUP_POLL_MS);
  }, [platform, publish, stopPolling]);

  useEffect(() => {
    const handleResult = (data: OAuthResultMessage) => {
      if (data?.type === "oauth-success") {
        settledRef.current = true;
        stopPolling();
        if (STATEFUL_PLATFORMS.has(platform)) {
          const key = oauthStateKey(platform);
          const expectedState = sessionStorage.getItem(key);
          sessionStorage.removeItem(key);
          if (!expectedState || data.payload?.state !== expectedState) {
            connectFailed(platform, "invalid_state");
            handlers.current.onError?.(t("accounts.link.invalidState"));
            return;
          }
        }
        handlers.current.onSuccess?.(data.payload);
      } else if (data?.type === "oauth-error") {
        settledRef.current = true;
        stopPolling();
        sessionStorage.removeItem(oauthStateKey(platform));
        connectFailed(platform, "auth_denied");
        handlers.current.onError?.(data.payload?.error ?? "Unknown error");
      }
    };

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      handleResult(event.data);
    };
    // Same-site only by design, so no origin to check. Every ecbot tab and
    // every mounted hook hears it: act only on the result that carries the
    // state this hook stored for its own click.
    const channel = new BroadcastChannel(OAUTH_RESULT_CHANNEL);
    channel.onmessage = (event: MessageEvent<OAuthResultMessage>) => {
      const expected = sessionStorage.getItem(oauthStateKey(platform));
      if (expected && event.data?.payload?.state === expected) {
        handleResult(event.data);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      channel.close();
      stopPolling();
    };
  }, [platform, stopPolling, t]);

  return { handleLinkClick };
}
