import { AIChatCard } from "@/components/ai-chat/ai-chat-card";
import { AIChatInput } from "@/components/ai-chat/ai-chat-input";
import { widgetChatTransport } from "@/components/ai-chat/use-ai-chat-stream";
import { ExclamationCircle } from "@medusajs/icons";
import { Heading, Text } from "@medusajs/ui";
import { TurnstileField, useTurnstile } from "@repo/auth/components";
import {
  widgetPublicControllerMetaV1,
  type WidgetVisitRequestDto,
} from "@repo/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import { useVisitorId } from "./use-visitor-id";
import { WidgetAiNotice } from "./widget-ai-notice";
import { useWidgetTheme } from "./use-widget-theme";
import { useWidgetTranscript } from "./use-widget-transcript";

// Empty (local dev / tests) renders no widget and the API, which is also
// unconfigured there, skips verification — the two switch off together.
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY;

// apps/api ENUM_WIDGET_STATUS_CODE_ERROR.NO_CHATBOT_ATTACHED.
const WIDGET_NO_AGENT_STATUS_CODE = 5513;

/**
 * The embeddable website chat widget (issue #374).
 *
 * Rendered inside the iframe that `public/widget.js` injects into a customer's
 * page, so it is deliberately outside `ProtectedRoute` and `AuthLayout` — the
 * visitor is anonymous and has no eccho session. The iframe is what isolates our
 * Tailwind Preflight from the host page's CSS.
 *
 * Where the widget is allowed to render is enforced by the `frame-ancestors`
 * CSP the Worker serves this page with (ADR-0014); the referrer check below is
 * a second, advisory layer that produces a readable message rather than a blank
 * frame when a key is pasted onto the wrong site.
 */
export function Widget() {
  const { t } = useTranslation();
  const { key } = useParams();
  const { visitorId, resetVisitorId } = useVisitorId(key);
  useWidgetTheme();

  // The parent page's URL. Only available cross-origin as an origin, which is
  // exactly the granularity the allowlist works at.
  const parentOrigin = useMemo(() => {
    if (!document.referrer) return undefined;
    try {
      return new URL(document.referrer).origin;
    } catch {
      return undefined;
    }
  }, []);

  // Set by widget.js when the visitor came through a tracked link.
  const source = useMemo(
    () =>
      new URLSearchParams(window.location.search).get("ecb_src") ?? undefined,
    [],
  );

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["widget-meta", key],
    queryFn: async () => {
      const res = await widgetPublicControllerMetaV1({
        path: { key: key! },
      });
      return (res.data as unknown as { data: WidgetMeta }).data;
    },
    enabled: !!key,
    // A widget key is fixed for the life of the page; a failure means the key
    // is wrong or revoked, and retrying will not change that.
    retry: false,
  });

  const turnstile = useTurnstile(
    TURNSTILE_SITE_KEY
      ? {
          siteKey: TURNSTILE_SITE_KEY,
          messages: {
            required: t("widget.turnstile.required"),
            failed: t("widget.turnstile.failed"),
          },
        }
      : undefined,
    "website-widget",
  );

  // Read through a ref so a re-issued challenge token doesn't rebuild the
  // transport (and with it the chat session) mid-conversation.
  const turnstileTokenRef = useRef<string | undefined>(undefined);
  turnstileTokenRef.current = turnstile.token;

  // Set by widget.js: the visitor's first page of the visit (Khách đến từ).
  const visit = useMemo(() => {
    try {
      const raw = new URLSearchParams(window.location.search).get("ecb_visit");
      const parsed: unknown = raw ? JSON.parse(raw) : undefined;
      return parsed && typeof parsed === "object"
        ? (parsed as WidgetVisitRequestDto)
        : undefined;
    } catch {
      return undefined;
    }
  }, []);

  const transport = useMemo(
    () =>
      widgetChatTransport(
        key ?? "",
        visitorId,
        parentOrigin,
        () => turnstileTokenRef.current,
        source,
        visit,
      ),
    [key, visitorId, parentOrigin, source, visit],
  );

  // Tell the loader the frame is alive so it can stop showing a spinner.
  useEffect(() => {
    window.parent?.postMessage({ type: "eccho:ready" }, "*");
  }, []);

  const originAllowed =
    !data ||
    data.allowedOrigins.length === 0 ||
    !parentOrigin ||
    data.allowedOrigins.some(
      (origin) => origin.toLowerCase() === parentOrigin.toLowerCase(),
    );

  if (isError && isNoAgentError(error)) {
    return (
      <WidgetUnavailable
        message={t("widget.noAgent")}
        hint={t("widget.noAgentHint")}
      />
    );
  }

  if (!key || isError) {
    return (
      <WidgetUnavailable
        message={t("widget.invalid")}
        hint={t("widget.invalidHint")}
      />
    );
  }

  if (isLoading || !data) {
    return <div className="bg-ui-bg-base h-screen w-screen" />;
  }

  if (!originAllowed) {
    return (
      <WidgetUnavailable
        message={t("widget.originNotAllowed")}
        hint={t("widget.invalidHint")}
      />
    );
  }

  return (
    <div className="bg-ui-bg-base flex h-screen w-screen flex-col">
      <AIChatCard
        heading={data.name}
        // The agent says hello in the conversation itself, not the header.
        greeting={data.welcomeMessage}
        // The real chatbot id stays server-side — it is only ever resolved from
        // the widget key. The card uses this solely for the tool-invocation
        // query key, which the widget transport disables anyway.
        chatbotId="website-widget"
        transport={transport}
        // The conversation follows the visitor id, so a fresh one is what makes
        // "restart" start empty instead of reloading the saved history.
        onRestart={resetVisitorId}
        // A customer gets the reply only, never the agent's tool calls.
        audience="customer"
        renderInput={
          <>
            {/* Rendered inside AIChatCard's provider — the transcript sync
                needs the chat context, which the card owns. */}
            <TranscriptSync
              widgetKey={key}
              visitorId={visitorId}
              privacyPolicyUrl={data.privacyPolicyUrl}
            />
            <AIChatInput />
            <div className="px-4 pb-3 empty:hidden">
              <TurnstileField turnstile={turnstile} />
            </div>
          </>
        }
        className="min-h-0 w-full flex-1 rounded-none border-0"
      />
    </div>
  );
}

/**
 * Writes polled messages into the chat context, and draws the notice of who
 * is answering, which the same poll keeps current.
 */
function TranscriptSync({
  widgetKey,
  visitorId,
  privacyPolicyUrl,
}: {
  widgetKey: string | undefined;
  visitorId: string;
  privacyPolicyUrl?: string;
}) {
  const { staffActive } = useWidgetTranscript({ widgetKey, visitorId });
  return (
    <WidgetAiNotice
      privacyPolicyUrl={privacyPolicyUrl}
      staffActive={staffActive}
    />
  );
}

type WidgetMeta = {
  name: string;
  avatar?: string;
  welcomeMessage?: string;
  primaryLanguage?: string;
  theme?: Record<string, unknown>;
  allowedOrigins: string[];
  privacyPolicyUrl?: string;
};

/** The key is right, but the owner has not attached an agent yet (#255). */
function isNoAgentError(error: unknown): boolean {
  const body = (error as { response?: { data?: { statusCode?: number } } })
    ?.response?.data;
  return body?.statusCode === WIDGET_NO_AGENT_STATUS_CODE;
}

function WidgetUnavailable({
  message,
  hint,
}: {
  message: string;
  hint: string;
}) {
  return (
    <div className="bg-ui-bg-base flex h-screen w-screen flex-col items-center justify-center gap-y-2 p-4 text-center">
      <ExclamationCircle className="text-ui-fg-muted" />
      <Heading level="h2">{message}</Heading>
      <Text size="small" className="text-ui-fg-subtle">
        {hint}
      </Text>
    </div>
  );
}
