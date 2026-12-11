import { useQueryClient } from "@tanstack/react-query";
import type { MessageGetResponseDto } from "@repo/client";
import { useEffect, useRef } from "react";
import type { ChatToolCall } from "@/types/chat-message";
import { applyBotToolCall } from "./apply-bot-tool-call";

type Seen = { conversationId: string; since: number; ids: Set<string> };

const time = (m: MessageGetResponseDto) => new Date(m.dateSent).getTime();

/**
 * Brings the side panel up to date when the message poll shows the bot used
 * a built-in tool (tag, follow-up, customer info). The calls already on screen
 * when the chat opens, or on older pages loaded later, are left alone.
 */
export function useBotToolSync(
  conversationId: string | undefined,
  customerId: string | undefined | null,
  messages: MessageGetResponseDto[],
  ready: boolean,
): void {
  const qc = useQueryClient();
  const seen = useRef<Seen | null>(null);

  useEffect(() => {
    if (!conversationId || !ready) return;
    const calls = messages.flatMap((m) =>
      m.authorType === "BOT"
        ? // SAFETY: the API serializes each entry as a ChatToolCall
          // (conversation-messaging.service); the generated type is loose.
          ((m.toolCalls ?? []) as ChatToolCall[]).map((call) => ({
            call,
            at: time(m),
          }))
        : [],
    );

    if (seen.current?.conversationId !== conversationId) {
      seen.current = {
        conversationId,
        since: Math.max(0, ...messages.map(time)),
        ids: new Set(calls.map(({ call }) => call.invocationId)),
      };
      return;
    }

    const { since, ids } = seen.current;
    for (const { call, at } of calls) {
      // A call on an older page, scrolled into view now. Not marked seen: the
      // API can attach a fresh call to the previous reply until its own reply
      // is saved, and the next poll moves it there.
      if (ids.has(call.invocationId) || at < since) continue;
      ids.add(call.invocationId);
      applyBotToolCall(qc, call, { conversationId, customerId });
    }
  }, [qc, conversationId, customerId, messages, ready]);
}
