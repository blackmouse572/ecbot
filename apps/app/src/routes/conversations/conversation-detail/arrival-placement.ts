import type { CustomerArrivalGetResponseDto } from "@/hooks/api/customer-arrivals";
import type { MessageGetResponseDto } from "@/hooks/api/conversations";

/**
 * Which message each source card sits above: the message that carried the
 * signal, or for a signal with no message (an ad tapped on an open chat) the
 * first message after it. Nhắn thẳng gets no card. Oldest first.
 */
export const arrivalsByMessage = (
  arrivals: CustomerArrivalGetResponseDto[],
  messages: MessageGetResponseDto[],
): Map<string, CustomerArrivalGetResponseDto[]> => {
  const byMessage = new Map<string, CustomerArrivalGetResponseDto[]>();
  const ids = new Set(messages.map((m) => m.id));

  for (const arrival of [...arrivals].reverse()) {
    if (arrival.kind === "DIRECT") continue;
    const at = new Date(arrival.createdAt).getTime();
    // A message on an older page not loaded yet gets its card when it is.
    const anchor = arrival.messageId
      ? ids.has(arrival.messageId)
        ? arrival.messageId
        : undefined
      : messages.find((m) => new Date(m.dateSent).getTime() >= at)?.id;

    if (anchor)
      byMessage.set(anchor, [...(byMessage.get(anchor) ?? []), arrival]);
  }

  return byMessage;
};
