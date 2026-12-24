import { analytics } from "@/analytics/analytics";
import { toolsQueryKeys } from "@/hooks/api/tools";
import {
  BUILT_IN_TOOL_KINDS,
  FILE_TOOL_PARTS,
  TOOL_STEP_ICONS,
} from "./constants";
import { pickAuthToken, tokenAtom } from "@/modules/auth";
import { impersonationAtom } from "@/modules/impersonation";
import type {
  ChatToolCall,
  ChatToolCallStatus,
  ToolKind,
} from "@/types/chat-message";
import { useChat } from "@ai-sdk/react";
import {
  type ChatAttachmentResponseDto,
  chatbotControllerUploadPreviewAttachmentV1,
  chatbotPreviewPublicControllerUploadAttachmentV1,
  client,
  widgetPublicControllerUploadAttachmentV1,
  type WidgetVisitRequestDto,
} from "@repo/client";
import { useQueryClient } from "@tanstack/react-query";
import { DefaultChatTransport, type UIMessage } from "ai";
import { getDefaultStore } from "jotai";
import { useEffect, useMemo, useRef } from "react";

/** `data-tool-meta` payload: what kind of tool a call is (apps/ai TOOL_META_KEY). */
export type ToolMeta = {
  kind: ToolKind;
  label?: string;
};

export type RenderModelToolCall = {
  toolCallId: string;
  toolName: string;
  input?: unknown;
  output?: unknown;
  state?: string;
  meta?: ToolMeta;
};

// The backend's `tool-output-available` `output` is a full
// ToolExecutionResponse — including for real failures, since the executor
// catches HTTP/timeout errors and returns `status: "error"` rather than
// raising (so the AI SDK part `state` is always "output-available").
type ToolExecutionOutput = {
  status?: "success" | "error";
  result?: unknown;
  errorMessage?: string;
  durationMs?: number;
};

// Built-in tools return their own object; a failure is `{ error }` (most
// built-ins) or `{ ok: false, reason }` (send_image).
type BuiltInOutput = {
  error?: unknown;
  ok?: boolean;
  reason?: unknown;
  triggeredHandoff?: boolean;
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Pure mapper from an AI-SDK tool part (as flattened by `partsToRenderModel`)
 * to the shared `ChatToolCall` render shape. Derives status/error/duration
 * from the tool's real output payload instead of assuming success. No React
 * involved so it's unit-testable in isolation.
 */
export function toolCallToChat(tc: RenderModelToolCall): ChatToolCall {
  const done = tc.state === "output-available";
  // Registry tools answer with a ToolExecutionResponse; built-ins answer with
  // their own object, which is the result itself.
  const registry =
    isObject(tc.output) && "invocationId" in tc.output
      ? (tc.output as ToolExecutionOutput)
      : undefined;
  const builtIn =
    !registry && isObject(tc.output) ? (tc.output as BuiltInOutput) : undefined;

  let error: string | undefined = registry?.errorMessage;
  if (builtIn && typeof builtIn.error === "string") error = builtIn.error;
  if (builtIn?.ok === false)
    error = typeof builtIn.reason === "string" ? builtIn.reason : "";
  const failed = registry ? registry.status === "error" : error !== undefined;

  const status: ChatToolCallStatus = !done
    ? "running"
    : failed
      ? "error"
      : "success";

  // An AI service ahead of this app may send a kind it does not know yet.
  const streamed = tc.meta?.kind;
  const known =
    streamed &&
    streamed !== ("knowledge" as string) &&
    streamed in TOOL_STEP_ICONS
      ? streamed
      : undefined;
  let kind: ToolKind = known ?? BUILT_IN_TOOL_KINDS[tc.toolName] ?? "tool";
  if (kind === "tag" && builtIn?.triggeredHandoff) kind = "handoff";

  return {
    invocationId: tc.toolCallId,
    toolName: tc.toolName,
    args: (tc.input as Record<string, unknown>) ?? {},
    status,
    result: registry
      ? registry.result
      : done && !failed
        ? tc.output
        : undefined,
    error: failed ? error : undefined,
    durationMs: registry?.durationMs,
    kind,
    label: tc.meta?.label,
  };
}

export type RenderModelFile = {
  url: string;
  mediaType: string;
  filename?: string;
};

export type RenderModel = {
  text: string;
  /** The text split at each tool call or step, one message each (#91), blanks dropped. */
  segments: string[];
  reasoning?: string;
  toolCalls: RenderModelToolCall[];
  files: RenderModelFile[];
  guardrail?: { reason: string };
  /** Knowledge-base sources found before the reply (`data-knowledge`). */
  knowledgeCount?: number;
};

type UIMessagePartLike = { type: string; [key: string]: unknown };

/**
 * Whether a rendered assistant message carries no content at all. A stream
 * that fails before producing any output leaves an empty in-flight message in
 * `useChat`'s message list — the caller renders the dedicated error marker
 * instead, so this empty message must not be shown as a blank bubble.
 */
export function isEmptyRenderModel(model: RenderModel): boolean {
  return (
    model.text === "" &&
    !model.reasoning &&
    !model.guardrail &&
    model.toolCalls.length === 0 &&
    model.files.length === 0
  );
}

/** A file part's name: apps/ai sends it in `providerMetadata.eccho`, since the
 * AI SDK keeps no `filename` on a streamed file part. */
function fileName(part: UIMessagePartLike): string | undefined {
  if (typeof part.filename === "string") return part.filename;
  const meta = part.providerMetadata as
    { eccho?: { filename?: unknown } } | undefined;
  const name = meta?.eccho?.filename;
  return typeof name === "string" ? name : undefined;
}

/** A send_image or send_media call that apps/ai rejected (`{ok: false}`):
 * no file part follows it, so it shows in the tool trace instead. */
function failedCall(part: UIMessagePartLike): boolean {
  if (part.state !== "output-available") return false;
  return (part.output as { ok?: boolean } | undefined)?.ok === false;
}

/**
 * Pure mapper from a `UIMessage["parts"]` array to a flat shape that's easy
 * to render: concatenated text, concatenated reasoning, tool calls keyed by
 * `toolCallId`, and the (at most one) guardrail block. No React involved so
 * this is unit-testable in isolation.
 */
export function partsToRenderModel(
  parts: readonly UIMessagePartLike[],
): RenderModel {
  const model: RenderModel = {
    text: "",
    segments: [],
    toolCalls: [],
    files: [],
  };
  // A tool call closes the current segment; the next text opens a new one.
  let segment: string | null = null;
  const closeSegment = () => {
    if (segment?.trim()) model.segments.push(segment);
    segment = null;
  };
  // `data-tool-meta` may arrive before or after its tool part; match by id.
  const metaById = new Map<string, ToolMeta>();

  for (const part of parts) {
    if (part.type === "text") {
      const text = (part.text as string | undefined) ?? "";
      model.text += text;
      segment = (segment ?? "") + text;
    } else if (part.type === "step-start") {
      // A step after a tool call: the widget's stream, whose tool parts the
      // API filters out, splits here.
      closeSegment();
    } else if (part.type === "reasoning") {
      model.reasoning =
        (model.reasoning ?? "") + ((part.text as string | undefined) ?? "");
    } else if (part.type === "file") {
      model.files.push({
        url: (part.url as string | undefined) ?? "",
        mediaType: (part.mediaType as string | undefined) ?? "",
        filename: fileName(part),
      });
    } else if (part.type === "data-guardrail") {
      const data = part.data as { reason: string } | undefined;
      model.guardrail = { reason: data?.reason ?? "" };
    } else if (part.type === "data-tool-meta") {
      const data = part.data as ToolMeta | undefined;
      if (typeof part.id === "string" && data?.kind)
        metaById.set(part.id, data);
    } else if (part.type === "data-knowledge") {
      const data = part.data as { count?: number } | undefined;
      if (data?.count) model.knowledgeCount = data.count;
    } else if (
      part.type.startsWith("tool-") &&
      (!FILE_TOOL_PARTS.has(part.type) || failedCall(part))
    ) {
      closeSegment();
      model.toolCalls.push({
        toolCallId: part.toolCallId as string,
        toolName: part.type.slice("tool-".length),
        input: part.input,
        output: part.output,
        state: part.state as string | undefined,
      });
    }
  }

  closeSegment();
  for (const call of model.toolCalls) call.meta = metaById.get(call.toolCallId);
  return model;
}

/**
 * Where a chat turn is sent and what identifies the caller.
 *
 * The same chat UI serves the authed operator preview and the public
 * share-link preview, which differ only in the endpoint, the extra body fields
 * and whether credentials travel with the request.
 */
export type ChatTransportConfig = {
  path: string;
  /**
   * Extra body fields. A function is read at send time, so a value that
   * changes during the conversation (a Turnstile token) stays fresh without
   * invalidating the memoized transport.
   */
  extraBody?: Record<string, unknown> | (() => Record<string, unknown>);
  /**
   * Body keys for the typed message and the session id. Defaults to
   * `{ message, chat_session_id }`; the API rejects a key its DTO lacks.
   */
  messageBody?: (message: string, sessionId: string) => Record<string, unknown>;
  /** Public routes are unguarded — sending credentials there is noise at best. */
  includeCredentials: boolean;
  /** Tool-invocation invalidation is an authed query; skip it when anonymous. */
  invalidateToolInvocations: boolean;
  /**
   * Stores one file for the next message and returns what to send back with
   * it. A surface without it takes text only.
   */
  upload?: (
    file: File,
    sessionId: string,
  ) => Promise<ChatAttachmentResponseDto>;
  /** Called as each message goes out, with its 1-based turn in the chat. */
  onSend?: (turnIndex: number) => void;
};

/** The stored file an upload endpoint answered with, or a thrown error. */
function uploaded(
  data: { data?: ChatAttachmentResponseDto } | undefined,
): ChatAttachmentResponseDto {
  if (!data?.data) throw new Error("Upload returned no file");
  return data.data;
}

export function workspaceChatTransport(
  workspaceSlug: string,
  chatbotId: string,
): ChatTransportConfig {
  return {
    path: `/api/v1/shared/${encodeURIComponent(workspaceSlug)}/chatbots/${encodeURIComponent(chatbotId)}/stream`,
    includeCredentials: true,
    // The member trying their own agent: the playground, never the widget.
    onSend: (turnIndex) =>
      analytics.capture("playground_message_sent", { turn_index: turnIndex }),
    invalidateToolInvocations: true,
    upload: async (file) => {
      const { data } = await chatbotControllerUploadPreviewAttachmentV1({
        path: { workspace: workspaceSlug, id: chatbotId },
        body: { file },
        throwOnError: true,
      });
      return uploaded(data);
    },
  };
}

export function shareChatTransport(
  token: string,
  getTurnstileToken?: () => string | undefined,
): ChatTransportConfig {
  return {
    // The token rides in the body, not the path: it is a bearer credential for
    // the LLM budget, and paths land in access logs and error breadcrumbs.
    path: "/api/v1/public/chatbots/preview/stream",
    extraBody: () => ({ token, turnstileToken: getTurnstileToken?.() }),
    includeCredentials: false,
    invalidateToolInvocations: false,
    // Uploads pass the same once-per-session Turnstile gate as a turn.
    upload: async (file, sessionId) => {
      const { data } = await chatbotPreviewPublicControllerUploadAttachmentV1({
        body: {
          file,
          token,
          chat_session_id: sessionId,
          turnstileToken: getTurnstileToken?.(),
        },
        throwOnError: true,
      });
      return uploaded(data);
    },
  };
}

export function widgetChatTransport(
  widgetKey: string,
  visitorId: string,
  parentOrigin: string | undefined,
  getTurnstileToken?: () => string | undefined,
  /** The tracked link code (`ecb_src`) the visitor arrived with. */
  source?: string,
  /** The visitor's first page of the visit, from widget.js (`ecb_visit`). */
  visit?: WidgetVisitRequestDto,
): ChatTransportConfig {
  return {
    path: `/api/v1/public/widget/${encodeURIComponent(widgetKey)}/messages`,
    // The widget key is public (ADR-0014), so it can sit in the path. What must
    // not is `parentOrigin`: it identifies the customer's own page, and paths
    // land in access logs.
    extraBody: () => ({
      visitorId,
      messageId: crypto.randomUUID(),
      parentOrigin,
      turnstileToken: getTurnstileToken?.(),
      ...(source && { source }),
      ...(visit && { visit }),
    }),
    // The widget keys its session by visitor, so it sends no session id.
    messageBody: (text) => ({ text }),
    includeCredentials: false,
    invalidateToolInvocations: false,
    // Passes the same gate as a message: allowed page, Turnstile, visitor.
    upload: async (file) => {
      const { data } = await widgetPublicControllerUploadAttachmentV1({
        path: { key: widgetKey },
        body: {
          file,
          visitorId,
          parentOrigin,
          turnstileToken: getTurnstileToken?.(),
        },
        throwOnError: true,
      });
      return uploaded(data);
    },
  };
}

type ClientConfigLike = {
  baseURL?: string;
  headers?: Record<string, unknown>;
};

/**
 * Pure request builder for the AI SDK transport. The SDK calls `fetch`
 * directly rather than going through the shared axios instance (so the
 * axios request interceptor never sees it) — base URL and API-key/language
 * headers are lifted off `@repo/client`'s config, and the bearer token is
 * passed in explicitly since it no longer lives on that shared config.
 */
export function buildChatStreamRequest({
  transport,
  clientConfig,
  token,
  id,
  messages,
}: {
  transport: ChatTransportConfig;
  clientConfig: ClientConfigLike;
  token: string | null;
  id: string;
  messages: readonly UIMessage[];
}): { api: string; headers: HeadersInit; body: Record<string, unknown> } {
  const last = messages.at(-1);
  const message =
    last?.parts
      ?.filter((part) => part.type === "text")
      .map((part) => (part as { text: string }).text)
      .join("") ?? "";
  // Files the provider uploaded before sending ride on the message metadata.
  const attachments = (
    last?.metadata as { attachments?: ChatAttachmentResponseDto[] } | undefined
  )?.attachments?.map(({ key, name }) => ({ key, name }));

  const headers = {
    ...((clientConfig.headers ?? {}) as Record<string, unknown>),
  };
  if (transport.includeCredentials) {
    if (token) headers.Authorization = `Bearer ${token}`;
  } else {
    delete headers.Authorization;
    delete headers["x-api-key"];
  }

  const extraBody =
    typeof transport.extraBody === "function"
      ? transport.extraBody()
      : transport.extraBody;

  return {
    // Strip a trailing slash so a base URL like `http://host/` doesn't
    // produce `//api/...`; concatenation (not `new URL`) preserves any
    // path prefix on the base URL, which an absolute-path `new URL` drops.
    api: `${(clientConfig.baseURL ?? "").replace(/\/$/, "")}${transport.path}`,
    headers: headers as HeadersInit,
    body: {
      ...extraBody,
      ...(transport.messageBody?.(message, id) ?? {
        message,
        chat_session_id: id,
      }),
      ...(attachments?.length ? { attachments } : {}),
    },
  };
}

/**
 * The bearer token a chat stream should send: a live impersonation token wins
 * over the operator's own, same rule as every other request.
 */
export const readStreamAuthToken = (): string | null => {
  const store = getDefaultStore();
  return pickAuthToken(store.get(impersonationAtom), store.get(tokenAtom));
};

/**
 * Wraps `@ai-sdk/react`'s `useChat` with a transport that talks to eccho's
 * chatbot stream endpoints, reusing the shared `@repo/client` axios config for
 * the base URL, auth and API-key headers.
 */
export function useAiChat({
  chatbotId,
  transport: transportConfig,
}: {
  chatbotId: string;
  transport: ChatTransportConfig;
}) {
  const queryClient = useQueryClient();
  const invalidatedToolCallIds = useRef<Set<string>>(new Set());

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: transportConfig.path,
        prepareSendMessagesRequest: ({ id, messages }) => {
          transportConfig.onSend?.(
            messages.filter((m) => m.role === "user").length,
          );
          return buildChatStreamRequest({
            transport: transportConfig,
            clientConfig: client.getConfig() as ClientConfigLike,
            // Read fresh at send time (not memoized) — same freshness the
            // old code got from reading client.getConfig() live, before
            // Authorization moved off the shared client config.
            token: readStreamAuthToken(),
            id,
            messages,
          });
        },
      }),
    [transportConfig],
  );

  const chat = useChat<UIMessage>({ transport });

  // Mirror the old hook's behaviour: as soon as a tool call's result lands
  // (state reaches `output-available`), invalidate the chatbot's tool
  // invocations list so the tool-invocations panel refreshes.
  const shouldInvalidate = transportConfig.invalidateToolInvocations;
  useEffect(() => {
    if (!shouldInvalidate) return;
    for (const message of chat.messages) {
      for (const part of message.parts as UIMessagePartLike[]) {
        if (
          part.type.startsWith("tool-") &&
          part.state === "output-available"
        ) {
          const toolCallId = part.toolCallId as string;
          if (!invalidatedToolCallIds.current.has(toolCallId)) {
            invalidatedToolCallIds.current.add(toolCallId);
            queryClient.invalidateQueries({
              queryKey: toolsQueryKeys.chatbotInvocations(chatbotId),
            });
          }
        }
      }
    }
  }, [chat.messages, chatbotId, queryClient, shouldInvalidate]);

  return chat;
}
